import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });
config({ path: ".env" });

// Use direct connection string (strip -pooler if present) for schema migrations per Neon best practices
const rawUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "";
const directUrl = rawUrl.replace("-pooler.", ".");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: directUrl,
  },
});
