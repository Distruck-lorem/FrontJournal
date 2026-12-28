import { describe, expect, it } from "vitest";
import { availableTags, planTagSelection, tagCategories } from "../trade-tags";
const options = availableTags([]);
const mss = options.find((t) => t.label.includes("(MSS)"))!;
const saved = {
  ...mss,
  label: "  market Structure   Shift (MSS) ",
  id: "custom-tag",
};
describe("trade tags", () => {
  it("offers ten new options per category even in existing journals", () => {
    expect(options).toHaveLength(30);
    for (const key of Object.keys(tagCategories))
      expect(options.filter((t) => t.category === key)).toHaveLength(10);
    expect(new Set(options.map((t) => t.id)).size).toBe(30);
  });
  it("prefers saved tags and keeps the same label in separate categories", () => {
    const different = { ...saved, category: "psychology", id: "different" };
    const matches = availableTags([saved, different]).filter((t) =>
      t.label.includes("(MSS)"),
    );
    expect(matches).toEqual([saved, different]);
  });
  it("resolves an existing preset even if saved after the form opened", () => {
    expect(planTagSelection([saved], [mss.id, saved.id])).toEqual({
      existing: [saved.id],
      missing: [],
    });
  });
  it("adds only requested presets once, without using a preset as a database ID", () => {
    const plan = planTagSelection([], [mss.id, mss.id]);
    expect(plan?.missing).toEqual([
      { category: mss.category, label: mss.label, color: mss.color },
    ]);
    expect(planTagSelection([saved], [])).toEqual({
      existing: [],
      missing: [],
    });
  });
  it("rejects unknown, stale or foreign IDs before writing", () => {
    for (const bad of ["another-user", "preset:unknown", null, 123])
      expect(planTagSelection([saved], [saved.id, bad])).toBeNull();
  });
});
