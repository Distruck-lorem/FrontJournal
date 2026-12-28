import { describe, expect, it } from "vitest";
import { matrixPointer } from "./matrix-pointer";

const rect = { left: 30, top: 250, width: 1000, height: 400 };

describe("Matrix pointer", () => {
  it("uses the displayed field before image dimensions are available", () => {
    const cursor = matrixPointer();
    cursor.move(230, 550, rect);
    cursor.advance(1 / 60);
    expect(cursor.x).toBeCloseTo(0.2);
    expect(cursor.y).toBeCloseTo(0.75);
    expect(cursor.a).toBeGreaterThan(0);
  });

  it("recovers after a collapsed field and follows the resized area", () => {
    const cursor = matrixPointer();
    cursor.move(30, 250, { ...rect, width: 0, height: 0 });
    cursor.advance(1 / 60);
    expect(cursor.a).toBe(0);
    cursor.move(430, 350, { ...rect, width: 500 });
    cursor.advance(1 / 60);
    expect(cursor.x).toBeCloseTo(0.8);
    expect(cursor.y).toBeCloseTo(0.25);
    cursor.move(130, 450, { ...rect, width: 500 });
    for (let i = 0; i < 18; ++i) cursor.advance(1 / 60);
    expect(cursor.x).toBeCloseTo(0.2);
    expect(cursor.y).toBeCloseTo(0.5);
  });

  it("fades out on leave and tracks a fresh entry on the opposite side", () => {
    const cursor = matrixPointer();
    cursor.move(0, 500, rect);
    cursor.advance(0.05);
    expect(cursor.x).toBe(0);
    cursor.reset();
    for (let i = 0; i < 40; ++i) cursor.advance(1 / 60);
    expect(cursor.a).toBe(0);
    cursor.move(1030, 500, rect);
    cursor.advance(1 / 60);
    expect(cursor.x).toBe(1);
    expect(cursor.a).toBeGreaterThan(0);
  });
});
