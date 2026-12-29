import { describe, it, expect } from "vitest";
import { hasIntroGap } from "./record";

function box(type: string, ...fields: (number | Buffer)[]): Buffer {
  const data = Buffer.concat(
    fields.map((field) => {
      if (typeof field !== "number") return field;
      const word = Buffer.alloc(4);
      word.writeUInt32BE(field);
      return word;
    }),
  );
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length + 8);
  header.write(type, 4);
  return Buffer.concat([header, data]);
}
function recording(duration: number) {
  const track = box(
    "trak",
    box("tkhd", 0, 0, 0, 1),
    box(
      "mdia",
      box("mdhd", 0x01000000, 0, 0, 0, 0, 30000),
      box("hdlr", 0, 0, Buffer.from("vide")),
    ),
  );
  const fragment = (id: number, sample: number) =>
    box(
      "traf",
      box("tfhd", 0, id),
      box("trun", 0x305, 2, 0, 0, 1000, 18000, sample, 20000),
    );
  return new Blob([
    new Uint8Array(box("moov", track)),
    new Uint8Array(box("moof", fragment(2, 60000), fragment(1, duration))),
  ]);
}
describe("Recorded video timing", () => {
  it("checks only frame durations of the video track", async () => {
    expect(await hasIntroGap(recording(1000))).toBe(false);
    expect(await hasIntroGap(recording(45000))).toBe(true);
  });
  it("leaves incompatible and incomplete MP4 headers alone", async () => {
    expect(await hasIntroGap(new Blob(["not fragmented"]))).toBe(false);
    expect(await hasIntroGap(recording(45000).slice(0, -2))).toBe(false);
  });
});
