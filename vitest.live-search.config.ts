import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/live-search-validation.live.ts"],
  },
});
