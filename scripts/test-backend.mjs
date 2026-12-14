// Website, extension and phone app must all use backend.config.json. npm run test:backend
import { readFileSync } from "node:fs";
const { url, publishableKey } = JSON.parse(readFileSync("backend.config.json", "utf8"));
const bad = [];
for (const f of ["extension/background.js", "mobile/.env", "vite.config.ts", "mobile/native/google-signin.ts", "mobile/app/index.tsx", "src/pages/ConnectAI.tsx"]) {
  const text = readFileSync(f, "utf8");
  for (const [, ref] of text.matchAll(/([a-z]{20})\.supabase\.co|sb-([a-z]{20})-auth/g)) if (ref && !url.includes(ref)) bad.push(`${f}: ${ref}`);
}
if (!readFileSync("extension/background.js", "utf8").includes(publishableKey)) bad.push("extension key differs");
if (bad.length) { console.error("Different database:\n" + bad.join("\n")); process.exit(1); }
console.log("All apps use the same database.");
