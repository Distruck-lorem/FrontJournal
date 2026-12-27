import { it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  read: vi.fn(),
  where: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ requireUser: mocks.user }));
vi.mock("@/lib/storage", () => ({ downloadScreenshotObject: mocks.read }));
vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({ innerJoin: () => ({ where: mocks.where }) }),
    }),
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
import { GET } from "@/app/api/screenshots/route";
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
