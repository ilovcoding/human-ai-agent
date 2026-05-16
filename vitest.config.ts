import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@human-ai-agent/core": `${root}packages/core/src/index.ts`,
      "@human-ai-agent/protocol": `${root}packages/protocol/src/index.ts`
    }
  },
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts"],
    restoreMocks: true
  }
});
