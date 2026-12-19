import { fileURLToPath } from "node:url";
import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [react()],
  env: {
    schema: {
      WC_AGENTS_DIR: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      WC_PROJECTS_DIR: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      WC_LLM_PROVIDERS: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      WC_DEFAULT_MODEL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
        max: 255,
      }),
      WC_REASONING_EFFORTS_CONFIG: envField.string({
        context: "server",
        access: "secret",
        optional: true,
        max: 4096,
      }),
      DATABASE_HOST: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      DATABASE_PORT: envField.number({
        context: "server",
        access: "secret",
        min: 1,
        max: 65535,
        int: true,
      }),
      DATABASE_NAME: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      DATABASE_APP_USERNAME: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      DATABASE_APP_PASSWORD: envField.string({
        context: "server",
        access: "secret",
        min: 1,
      }),
      WC_AUTH_TOKEN: envField.string({
        context: "server",
        access: "secret",
        min: 32,
        max: 512,
      }),
      BETTER_AUTH_SECRET: envField.string({
        context: "server",
        access: "secret",
        min: 32,
        max: 512,
      }),
      BETTER_AUTH_URL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
        max: 2048,
      }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  },
});
