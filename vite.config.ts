import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import backend from "./backend.config.json";
import { componentTagger } from "lovable-tagger";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";

// Static "most common words" pages (/words/**, scripts/word-pages.mjs): plain HTML
// written into dist after the app build, so Google reads them without JavaScript
// and Cloudflare's build command stays `npx vite build`.
function wordPages(mode: string): Plugin {
  return {
    name: "linguascript-word-pages",
    apply: "build",
    async closeBundle() {
      const env = loadEnv(mode, process.cwd(), "VITE_");
      const { renderWordPages } = await import("./scripts/word-pages.mjs");
      const { writeSitemap } = await import("./scripts/generate-sitemap");
      const paths = renderWordPages(path.resolve(__dirname, "dist"), __dirname, {
        supabaseUrl: backend.url, supabaseKey: backend.publishableKey,
      });
      console.log(`word pages: ${paths.length} written`);
      // Cloudflare invokes vite directly, bypassing package.json's prebuild hook.
      await writeSitemap(path.resolve(__dirname, "dist/sitemap.xml"), { ...env, VITE_SUPABASE_URL: backend.url, VITE_SUPABASE_PUBLISHABLE_KEY: backend.publishableKey });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // The database is fixed here, not in .env: Lovable rewrites .env with its old
  // project, which broke sign-in (website and extension on different databases).
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(backend.url),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(backend.publishableKey),
    "import.meta.env.VITE_SUPABASE_PROJECT_ID": JSON.stringify(backend.projectId),
  },
  server: {
    host: "0.0.0.0",
    port: 8080,
  },
  plugins: [react(), mcpPlugin(), mode === "development" && componentTagger(), wordPages(mode)].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Shared rules for the website, the phone app and future apps (packages/core).
      "@linguascript/core": path.resolve(__dirname, "./packages/core/src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // three.js + loaders — only used by 3D components, never the app shell
          if (id.includes("three/")) return "three";
          // Supabase client — shared by most pages but separate from UI libs
          if (id.includes("@supabase/")) return "supabase";
          // Framer motion — UI animations, shared but split from supabase
          if (id.includes("framer-motion")) return "framer";
          // Radix UI primitives — large but tree-shakeable
          if (id.includes("@radix-ui/")) return "radix";
          // canvas-confetti — celebration only
          if (id.includes("canvas-confetti")) return "confetti";
        },
      },
    },
  },
}));

