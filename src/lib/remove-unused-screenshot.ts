import { eq } from "drizzle-orm";
import { db, tradeScreenshots } from "@/db";
import { deleteScreenshotObject } from "./storage";

// Imported setups share a file, but each entry owns its own attachment row.
export async function removeUnusedScreenshot(key: string) {
  if (key.includes("/groups/")) {
    const [inUse] = await db
      .select({ id: tradeScreenshots.id })
      .from(tradeScreenshots)
      .where(eq(tradeScreenshots.storageKey, key))
      .limit(1);
    if (inUse) return;
  }
  await deleteScreenshotObject(key);
}
