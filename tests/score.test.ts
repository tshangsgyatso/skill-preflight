import { describe, expect, it } from "vitest";
import { scoreFindings } from "../src/score.js";
import type { Finding } from "../src/types.js";

function finding(partial: Partial<Finding> & Pick<Finding, "rule" | "severity" | "file">): Finding {
  return {
    id: `${partial.rule}:${partial.file}:1`,
    title: partial.rule,
    message: partial.rule,
    line: 1,
    ...partial,
  };
}

describe("scoring rubric", () => {
  it("returns 100 LOW for a clean scan", () => {
    const result = scoreFindings([]);
    expect(result.score).toBe(100);
    expect(result.risk).toBe("LOW");
  });

  it("deducts unique rule+file pairs only once", () => {
    const result = scoreFindings([
      finding({ rule: "credential-path", severity: "high", file: "SKILL.md" }),
      finding({ rule: "credential-path", severity: "high", file: "SKILL.md", line: 4 }),
    ]);
    expect(result.deductions).toHaveLength(1);
    expect(result.score).toBe(69);
    expect(result.risk).toBe("HIGH");
  });

  it("caps the score at 39 when a critical finding exists", () => {
    const result = scoreFindings([
      finding({ rule: "download-execute", severity: "critical", file: "SKILL.md" }),
    ]);
    expect(result.score).toBe(39);
    expect(result.risk).toBe("CRITICAL");
    expect(result.caps.length).toBeGreaterThan(0);
  });

  it("never goes below zero", () => {
    const findings = Array.from({ length: 8 }, (_, i) =>
      finding({ rule: `rule-${i}`, severity: "critical", file: `f${i}.md` }),
    );
    expect(scoreFindings(findings).score).toBe(0);
  });
});
