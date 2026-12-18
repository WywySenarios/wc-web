/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

const dbTest = process.env.WC_TEST_DATABASE === "1";

process.env.WC_AGENTS_DIR ??= "/tmp/wc-agents";
process.env.WC_PROJECTS_DIR ??= "/tmp/wc-projects";
process.env.WC_LLM_PROVIDERS ??= "/tmp/wc-providers";
if (!dbTest) {
  process.env.DATABASE_HOST ??= "test";
  process.env.DATABASE_PORT ??= "5432";
  process.env.DATABASE_NAME ??= "test";
  process.env.DATABASE_APP_USERNAME ??= "test";
  process.env.DATABASE_APP_PASSWORD ??= "test";
}

export default getViteConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
