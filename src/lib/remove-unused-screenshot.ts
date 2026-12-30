import { inArray } from "drizzle-orm";
import { db, tradeScreenshots } from "@/db";
import { deleteScreenshotObject } from "./storage";

// Imported setups share a file, but each entry owns its own attachment row.
export async function removeUnusedScreenshot(key: string) {
  await removeUnusedScreenshots([key]);
}

export async function removeUnusedScreenshots(keys: string[]) {
  const pending = new Set(keys);
  const shared = [...pending].filter((key) => key.includes("/groups/"));
  if (shared.length) {
    const inUse = await db
      .select({ key: tradeScreenshots.storageKey })
      .from(tradeScreenshots)
      .where(inArray(tradeScreenshots.storageKey, shared));
    for (const row of inUse) pending.delete(row.key);
  }
  const unused = [...pending];
  for (let i = 0; i < unused.length; i += 8)
    await Promise.allSettled(
      unused.slice(i, i + 8).map(deleteScreenshotObject),
    );
}
