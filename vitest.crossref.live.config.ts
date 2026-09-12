import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/crossref.live.ts"],
  },
});
