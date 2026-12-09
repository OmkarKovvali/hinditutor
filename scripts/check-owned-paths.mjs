import fs from "node:fs";

/**
 * Parse simple YAML frontmatter (`id`, `status`, `depends_on`, `owned_paths`) from a ticket file.
 */
export function parseTicketFrontmatter(markdown) {
  const match = markdown.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const out = {};
  for (const line of match[1].split("\n")) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const raw = line.slice(idx + 1).trim();
    if (raw.startsWith("[") && raw.endsWith("]")) {
      out[key] = raw
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    } else {
      out[key] = raw.replace(/^["']|["']$/g, "");
    }
  }
  return out;
}

/**
 * Check that every changed file falls within at least one allowed owned_paths prefix.
 */
export function findOwnedPathViolations(changedFiles, ownedPaths) {
  if (!ownedPaths || ownedPaths.length === 0) return [];
  return changedFiles.filter(
    (file) => !ownedPaths.some((prefix) => file.startsWith(prefix))
  );
}

// CLI mode: node scripts/check-owned-paths.mjs tickets/T05.md file1 file2 ...
if (process.argv[1] && process.argv[1].endsWith("check-owned-paths.mjs")) {
  const [ticketFile, ...changedFiles] = process.argv.slice(2);
  if (!ticketFile) {
    console.error("Usage: node scripts/check-owned-paths.mjs <ticket.md> <changedFiles...>");
    process.exit(1);
  }
  const meta = parseTicketFrontmatter(fs.readFileSync(ticketFile, "utf8"));
  const violations = findOwnedPathViolations(changedFiles, meta.owned_paths || []);
  if (violations.length > 0) {
    console.error("❌ Owned-path violations for", ticketFile);
    for (const v of violations) console.error("  -", v);
    process.exit(1);
  }
  console.log("✓ All changed files are within owned_paths.");
}
