import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PACKAGES_DIR = path.join(ROOT, "packages");

/**
 * Hard architectural import rules:
 * - contracts: zero internal package imports
 * - voice-relay: only @hinditutor/contracts
 * - web: only @hinditutor/contracts
 * - mcp: only @hinditutor/contracts
 */
const ALLOWED_INTERNAL = {
  contracts: new Set([]),
  "voice-relay": new Set(["@hinditutor/contracts"]),
  web: new Set(["@hinditutor/contracts"]),
  mcp: new Set(["@hinditutor/contracts"]),
};

const IMPORT_RE =
  /(?:import\s+[\s\S]*?\s+from\s+|import\s*\(|export\s+[\s\S]*?\s+from\s+)["']([^"']+)["']/g;

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const violations = [];

for (const pkgName of Object.keys(ALLOWED_INTERNAL)) {
  const pkgSrc = path.join(PACKAGES_DIR, pkgName, "src");
  const allowed = ALLOWED_INTERNAL[pkgName];

  for (const file of walk(pkgSrc)) {
    const content = fs.readFileSync(file, "utf8");
    const rel = path.relative(ROOT, file);

    for (const match of content.matchAll(IMPORT_RE)) {
      const spec = match[1];

      // Block cross-package relative traversal (e.g. ../../voice-relay/...)
      if (spec.startsWith(".")) {
        const resolved = path.resolve(path.dirname(file), spec);
        const pkgRoot = path.join(PACKAGES_DIR, pkgName);
        if (!resolved.startsWith(pkgRoot + path.sep) && resolved !== pkgRoot) {
          violations.push(
            `${rel}: relative import escapes packages/${pkgName} -> "${spec}"`
          );
        }
        continue;
      }

      // Block disallowed @hinditutor/* imports
      if (spec.startsWith("@hinditutor/")) {
        if (!allowed.has(spec)) {
          violations.push(
            `${rel}: packages/${pkgName} is not allowed to import "${spec}"`
          );
        }
      }
    }
  }
}

if (violations.length > 0) {
  console.error("❌ Architecture boundary violations detected:\n");
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log("✓ Architecture boundaries clean across all packages.");
