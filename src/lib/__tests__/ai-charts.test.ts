import { describe, it, expect } from "vitest";
import {
  chartFacts,
  describeChart,
  executionReview,
  savedCharts,
  validateCharts,
  type Observation,
} from "../ai/charts";
import { demoSource } from "../ai/demo";
import { chartRequest, readChart } from "../../../scripts/chart-vision.mjs";
import sharp from "sharp";
const entry: Observation = {
  stage: "ENTRY",
  chart: "price_chart",
  trend: "rising",
  marker: "visible",
  location: "middle",
  approach: "rising",
};
const exit: Observation = { ...entry, stage: "EXIT", approach: "falling" };
describe("chart analysis", () => {
  it("compares fills to recorded levels without guessing missing prices", () => {
    const t = {
      ...demoSource.trades[0],
      entryPrice: 22000,
      exitPrice: 22010,
      stopLoss: 21995,
      takeProfit: 22010,
    };
    expect(executionReview(t)?.move).toBe(10);
    expect(executionReview(t)?.note).toContain("sama dengan TP");
    const short = executionReview({
      ...t,
      direction: "SHORT",
      stopLoss: 22005,
      takeProfit: 21990,
    });
    expect(short?.move).toBe(-10);
    expect(short?.note).toContain("melewati SL");
    expect(executionReview({ ...t, exitPrice: null })).toBeNull();
  });
  it("never swaps or invents stages", () => {
    expect(validateCharts([entry, exit], ["ENTRY", "EXIT"])).toEqual([
      entry,
      exit,
    ]);
    expect(() => validateCharts([exit, entry], ["ENTRY", "EXIT"])).toThrow(
      "VISION",
    );
    expect(() => validateCharts([entry, entry], ["ENTRY", "ENTRY"])).toThrow();
    expect(() =>
      validateCharts([{ ...entry, trend: "uncertain" }], ["ENTRY"]),
    ).toThrow();
    expect(() => validateCharts([entry], ["ENTRY", "EXIT"])).toThrow();
  });
  it("separates entry, exit and trade direction", () => {
    expect(describeChart(entry, "LONG")).toContain("sejalan");
    expect(describeChart(entry, "SHORT")).toContain("melawan");
    expect(describeChart(exit, "LONG")).toContain("melawan");
    expect(describeChart(exit, "SHORT")).toContain("searah");
  });
  it("does not claim timing when a marker or chart is missing", () => {
    expect(describeChart({ ...entry, marker: "unclear" }, "LONG")).toContain(
      "belum bisa dinilai",
    );
    expect(describeChart({ ...entry, chart: "unclear" }, "LONG")).not.toContain(
      "naik",
    );
  });
  it("binds each image to its trade and stage and excludes private metadata", () => {
    const s = {
      stage: "ENTRY",
      tradeId: "A",
      storageKey: "PRIVATE",
      url: "PRIVATE",
      caption: "PRIVATE",
      id: "a",
    };
    const t = {
      ...demoSource.trades[0],
      id: "A",
      screenshots: [
        s,
        { ...s, id: "b", tradeId: "B" },
        { ...s, id: "x", stage: "EXIT" },
      ],
    };
    expect(savedCharts(t, "ENTRY")).toEqual([s]);
    expect(savedCharts(t, "EXIT").map((x) => x.id)).toEqual(["x"]);
    expect(JSON.stringify(chartFacts(t, [entry, exit]))).not.toContain(
      "PRIVATE",
    );
  });
  it("rejects duplicates, URLs, arbitrary parameters and excessive payloads", () => {
    const a = { stage: "ENTRY", jpeg: "/9j/" + "a".repeat(100) };
    for (const images of [
      [],
      [a, a],
      [{ ...a, stage: "REVIEW" }],
      [{ ...a, url: "file.jpg" }],
      [{ ...a, jpeg: "https://example.org" }],
      [{ ...a, jpeg: "/9j/" + "a".repeat(1600000) }],
    ]) {
      expect(chartRequest.safeParse({ images }).success).toBe(false);
    }
  });
  it("rejects malformed JPEGs and skips a blank frame before inference", async () => {
    const inspect = (jpeg: string) =>
      readChart(
        { stage: "ENTRY", jpeg },
        "dummy",
        "invalid",
        new AbortController().signal,
      );
    expect(await inspect("/9j/" + "a".repeat(100))).toMatchObject({
      error: "IMAGE",
    });
    const blank = await sharp({
      create: { width: 200, height: 120, channels: 3, background: "black" },
    })
      .jpeg()
      .toBuffer();
    expect(await inspect(blank.toString("base64"))).toMatchObject({
      chart: "unclear",
      marker: "unclear",
    });
  });
});
