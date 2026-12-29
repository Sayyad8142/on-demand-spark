import { defineConfig, type PluginOption } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { workerReviewIsolation } from "./scripts/worker-review-isolation";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: './',
  server: {
    host: "::",
    port: 8080,
  },
  // Plugins may resolve a second copy of vite types; the runtime objects are identical.
  plugins: [workerReviewIsolation(mode), react(), mode === "development" && componentTagger()].filter(Boolean) as unknown as PluginOption[],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
