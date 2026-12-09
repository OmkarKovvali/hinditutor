import { describe, expect, it } from "vitest";
import {
  findOwnedPathViolations,
  parseTicketFrontmatter,
} from "./check-owned-paths.mjs";

describe("ticket frontmatter & owned_paths guard", () => {
  it("parses id, status, depends_on, and owned_paths cleanly", () => {
    const md = `---
id: T05
status: ready
depends_on: [T03, T04]
owned_paths: [packages/web/, packages/contracts/]
---
# Add dark mode toggle`;
    const meta = parseTicketFrontmatter(md);
    expect(meta.id).toBe("T05");
    expect(meta.status).toBe("ready");
    expect(meta.depends_on).toEqual(["T03", "T04"]);
    expect(meta.owned_paths).toEqual(["packages/web/", "packages/contracts/"]);
  });

  it("flags files edited outside owned_paths", () => {
    const violations = findOwnedPathViolations(
      ["packages/web/src/App.tsx", "packages/mcp/src/server.ts"],
      ["packages/web/"]
    );
    expect(violations).toEqual(["packages/mcp/src/server.ts"]);
  });
});
