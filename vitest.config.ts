import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { lunoThemeColorRulesPlugin } from "./scripts/lunoThemeColorRulesPlugin";

export default defineConfig({
  plugins: [react(), lunoThemeColorRulesPlugin(__dirname)],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    deps: {
      optimizer: {
        client: {
          enabled: true,
          noDiscovery: true,
          include: [
            "lucide-react",
            "@tabler/icons-react",
            "@phosphor-icons/react",
            "iconoir-react/regular",
            "@remixicon/react",
            "@uiw/react-codemirror",
            "@codemirror/state",
            "@codemirror/view",
            "@codemirror/language",
            "@codemirror/commands",
            "@codemirror/search",
            "@codemirror/lang-html",
            "@codemirror/lang-css",
            "@codemirror/lang-javascript",
            "@lezer/highlight",
          ],
        },
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
