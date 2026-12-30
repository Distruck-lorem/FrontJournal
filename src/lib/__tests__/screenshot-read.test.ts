import { it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  read: vi.fn(),
  where: vi.fn(),
  upload: vi.fn(),
  insert: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ requireUser: mocks.user }));
vi.mock("@/lib/storage", () => ({
  downloadScreenshotObject: mocks.read,
  uploadScreenshotObject: mocks.upload,
  getScreenshotPresignedUrl: async () => "signed",
  isObjectStorageConfigured: () => true,
}));
vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: mocks.where,
        innerJoin: () => ({ where: mocks.where }),
      }),
    }),
    insert: () => ({ values: mocks.insert }),
  },
  trades: { id: "trade", userId: "owner" },
  tradeScreenshots: {
    id: "id",
    userId: "user",
    storageKey: "key",
    tradeId: "source",
  },
}));
vi.mock("drizzle-orm", () => ({
  eq: (a: string, b: string) => [a, b],
  and: (...filters: unknown[]) => filters,
}));
import { GET, POST } from "@/app/api/screenshots/route";
const id = "30000000-0000-4000-8000-000000000001";
const trade = "40000000-0000-4000-8000-000000000002";
const request = (key = id) =>
  new Request(
    "https://example.com/api/screenshots?id=" + key + "&tradeId=" + trade,
  );
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "viewer" });
  mocks.where.mockResolvedValue([{ key: "private-object" }]);
});
it("requires a user and valid IDs before accessing storage", async () => {
  mocks.user.mockResolvedValueOnce(null);
  expect((await GET(request())).status).toBe(401);
  expect((await GET(request("invalid"))).status).toBe(400);
  expect(mocks.read).not.toHaveBeenCalled();
});
it("checks both owners and both IDs and refuses unknown images", async () => {
  mocks.where.mockResolvedValueOnce([]);
  expect((await GET(request())).status).toBe(404);
  expect(mocks.where).toHaveBeenCalledWith(
    expect.arrayContaining([
      ["user", "viewer"],
      ["owner", "viewer"],
      ["id", id],
      ["trade", trade],
    ]),
  );
  expect(mocks.read).not.toHaveBeenCalled();
});
it("streams private images without caching and rejects non-image objects", async () => {
  mocks.read.mockResolvedValueOnce(new Blob(["test"], { type: "image/png" }));
  const res = await GET(request());
  expect(mocks.read).toHaveBeenCalledWith("private-object");
  expect(await res.text()).toBe("test");
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  mocks.read.mockResolvedValueOnce({ type: "text/html", size: 50 });
  expect((await GET(request())).status).toBe(415);
  mocks.read.mockResolvedValueOnce({ type: "image/jpeg", size: 9000000 });
  expect((await GET(request())).status).toBe(413);
});

it("stores takeaway copies separately with matching filenames for a shared photo", async () => {
  mocks.insert.mockImplementation((row) => ({ returning: async () => [row] }));
  async function upload(tradeId: string, body: string) {
    mocks.where.mockResolvedValueOnce([{ id: tradeId }]);
    const data = new FormData();
    data.set("file", new File([body], "chart.png", { type: "image/png" }));
    data.set("tradeId", tradeId);
    data.set("stage", "TAKEAWAY");
    const response = await POST(
      new Request("https://example.com/api/screenshots", {
        method: "POST",
        body: data,
      }),
    );
    const { screenshot } = await response.json();
    expect(screenshot).toMatchObject({
      tradeId,
      userId: "viewer",
      stage: "TAKEAWAY",
    });
    expect(
      screenshot.storageKey.startsWith("viewer/" + tradeId + "/takeaway-"),
    ).toBe(true);
    return screenshot.storageKey.split("/").pop();
  }
  const first = await upload(trade, "same");
  expect(await upload(id, "same")).toEqual(first);
  expect(await upload(id, "different")).not.toEqual(first);
  expect(mocks.upload).toHaveBeenCalledTimes(3);
});
