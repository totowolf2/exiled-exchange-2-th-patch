import path from "path";
import { readFile, writeFile } from "node:fs/promises";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { makeIndexFilesPlugin } from "./src/assets/vite-plugin-make-indexes";

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    target: "esnext",
    assetsInlineLimit: 0,
    sourcemap: true,
  },
  optimizeDeps: {
    esbuildOptions: { target: "esnext" },
  },
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag === "webview",
        },
      },
    }),
    makeIndexFilesPlugin(),
    {
      name: "inline-overlay-styles",
      apply: "build",
      async writeBundle({ dir }) {
        if (!dir) throw new Error("Missing renderer output directory");
        const pagePath = path.join(dir, "index.html");
        let page = await readFile(pagePath, "utf8");
        const links = [
          ...page.matchAll(
            /<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="\/(assets\/[\w.-]+\.css)")[^>]*>/gi,
          ),
        ];
        if (!links.length) throw new Error("Missing renderer stylesheet");
        for (const [link, filename] of links) {
          const css = (await readFile(path.join(dir, filename), "utf8")).replace(
            /^@charset\s+"UTF-8";\s*/i,
            "",
          );
          if (!css.trim() || /<\/\s*style\b/i.test(css)) {
            throw new Error(`Cannot inline renderer stylesheet ${filename}`);
          }
          page = page.replace(link, () => `<style>\n${css}\n</style>`);
        }
        await writeFile(pagePath, page);
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@ipc": path.resolve(__dirname, "./src/../../ipc"),
      "@specs": path.resolve(__dirname, "./specs"),
    },
    extensions: [".ts", ".js", ".vue", ".json"],
  },
  define: {
    "import.meta.vitest": "undefined",
  },
  server: {
    proxy: {
      "^/(config|uploads|proxy)": { target: "http://127.0.0.1:8584" },
      "/events": { ws: true, target: "http://127.0.0.1:8584" },
    },
  },
});
