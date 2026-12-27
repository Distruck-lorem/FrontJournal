import { describe, expect, it } from "vitest";
import { demoDate, demoSource } from "../ai/demo";
import {
  dates,
  makeReview,
  nyDay,
  selectFacts,
  validateReply,
} from "../ai/review";

const now = new Date(demoDate);
const scope = { accountId: "demo", ...dates("week", now) };
const source = () => structuredClone(demoSource);
const sample = makeReview(demoSource, scope, now)!;
describe("Local AI journal context", () => {
  it("keeps preset evidence within its intended topic", () => {
    expect(sample.facts.map((f) => f.context).join(" ")).not.toMatch(
      /\$|−|2026/,
    );
    expect(
      selectFacts("Bandingkan setup", sample.facts).map((f) => f.topic),
    ).toEqual(["setup", "setup"]);
    expect(
      selectFacts("Risiko akun", sample.facts).map((f) => f.topic),
    ).toEqual(["risk"]);
    expect(selectFacts("Entry setelah rugi", sample.facts)[0].text).toContain(
      "2 transaksi pada 2 hari",
    );
    expect(selectFacts("Apa lagi?", sample.facts)).toEqual(sample.facts);
  });
  it("matches the dashboard and cites the exact re-entry pairs", () => {
    expect(sample.summary).toMatchObject({
      netPnl: 150,
      totalTrades: 8,
      winRate: 37.5,
      profitFactor: 1.36,
    });
    const fact = sample.facts.find((f) => f.text.startsWith("Entry ulang"))!;
    expect(fact.ids).toEqual([
      "example-1",
      "example-2",
      "example-6",
      "example-7",
    ]);
    expect(fact.text).toContain("−$130.00");
    expect(fact.text).toContain("$280.00");
  });
  it("uses NY dates through DST and calendar boundaries", () => {
    expect(nyDay("2026-07-01T03:59:00Z")).toBe("2026-06-30");
    expect(nyDay("2026-12-01T04:59:00Z")).toBe("2026-11-30");
    expect(dates("week", new Date("2026-01-01T14:00:00Z")).start).toBe(
      "2025-12-29",
    );
    expect(dates("month", now).start).toBe("2026-11-12");
  });
  it("excludes other accounts, open trades and private fields", () => {
    const data = source();
    const trade = data.trades[0];
    Object.assign(trade, {
      notes: "PRIVATE",
      screenshots: [{ url: "PRIVATE" }],
      emotionState: "PRIVATE",
    });
    data.trades.push(
      { ...trade, id: "other", accountId: "unrelated", netPnl: 10000 },
      { ...trade, id: "open", status: "OPEN", netPnl: 10000 },
    );
    data.accounts[0].name = "PRIVATE";
    const result = makeReview(data, scope, now)!;
    expect(result.summary.netPnl).toBe(150);
    expect(JSON.stringify(result.facts)).not.toContain("PRIVATE");
    expect(makeReview(data, { ...scope, tradeId: "other" })?.facts).toEqual([]);
    expect(makeReview(data, { ...scope, accountId: "ALL" })).toBeNull();
  });
  it("keeps account-wide rule state while filtering one trade", () => {
    const one = makeReview(source(), { ...scope, tradeId: "example-2" }, now)!;
    expect(one.summary.netPnl).toBe(-60);
    expect(one.facts.find((f) => f.text.startsWith("Aturan akun"))).toEqual(
      sample.facts.find((f) => f.text.startsWith("Aturan akun")),
    );
    expect(
      one.facts.flatMap((f) => f.ids).every((id) => id === "example-2"),
    ).toBe(true);
  });
  it("does not infer discipline, R or a finite profit factor from defaults", () => {
    const one = makeReview(source(), { ...scope, tradeId: "example-0" }, now)!;
    const text = one.facts.map((f) => f.text).join(" ");
    expect(text).toContain("belum terverifikasi");
    expect(text).toContain("Tidak ada R");
    expect(text).toContain("Profit factor belum terukur");
    expect(text).not.toContain("99.99");
  });
  it("ignores missing exit times, overlapping trades and empty periods", () => {
    const data = source();
    data.trades[1].exitTime = null;
    data.trades[6].exitTime = data.trades[7].exitTime;
    expect(
      makeReview(data, scope, now)!.facts.find((f) =>
        f.text.startsWith("Entry ulang"),
      )!.ids,
    ).toEqual([]);
    expect(
      makeReview(data, { ...scope, start: "2027-01-01", end: "2027-01-02" })!
        .facts,
    ).toEqual([]);
  });
  it("handles breakevens without dividing by zero", () => {
    const data = source();
    Object.assign(data.trades[0], { status: "BREAKEVEN", netPnl: 0 });
    expect(
      makeReview(data, { ...scope, tradeId: "example-0" })!.facts[0].text,
    ).toContain("win rate belum terukur");
  });
  it("rejects ungrounded values and links and resolves only supported evidence", () => {
    const output = {
      ulasan: "Periksa hasil per sesi.",
      tindakLanjut: "Tinjau jurnal.",
      bukti: ["A", "A"],
    };
    expect(validateReply(output, sample.facts)?.evidence).toEqual([
      sample.facts[0],
    ]);
    for (const change of [
      { bukti: ["Z"] },
      { ulasan: "Profit $300" },
      { ulasan: "tiga puluh dolar" },
      { bukti: [] },
      { tindakLanjut: "https://example.org" },
      { tradeId: "other" },
    ]) {
      expect(validateReply({ ...output, ...change }, sample.facts)).toBeNull();
    }
  });
});
