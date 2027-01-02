import { defineConfig } from "vitest/config"
import { fileURLToPath } from "node:url"

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    // 需要瀏覽器環境的測試檔在第一行標 // @vitest-environment jsdom
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/*.test.ts", "**/*.test.tsx"],
    // .orca/worktrees 底下是其他分支的 worktree
    exclude: ["node_modules/**", ".next/**", ".orca/**"],
  },
})
