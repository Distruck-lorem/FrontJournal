import path from "node:path";
import sharp from "sharp";
import { expect, it } from "vitest";
import gallery from "./gallery.json";

it.each(gallery)("preserves the silhouette of $id in both sizes", async ({ id }) => {
  for (const folder of ["", "thumbs"]) {
    const file = path.join("public", "obsidian", "gallery", folder, id + ".webp");
    const alpha = await sharp(file).extractChannel("alpha").raw().toBuffer();
    let clear = 0;
    let solid = 0;
    for (const value of alpha) {
      if (value < 10) clear++;
      if (value > 235) solid++;
    }
    expect(clear / alpha.length, file).toBeGreaterThan(0.05);
    expect(solid / alpha.length, file).toBeGreaterThan(0.05);
  }
});
