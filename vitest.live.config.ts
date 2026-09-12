import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/openalex.live.ts"],
  },
});
