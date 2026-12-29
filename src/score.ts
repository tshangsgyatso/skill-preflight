import type { Finding, RiskLevel, ScoreBreakdown, Severity } from "./types.js";

export const SEVERITY_WEIGHTS: Record<Severity, number> = {
  critical: 40,
  high: 18,
  medium: 8,
  info: 2,
};

export function scoreFindings(findings: Finding[]): ScoreBreakdown {
  const seen = new Set<string>();
  const deductions: ScoreBreakdown["deductions"] = [];
  const caps: string[] = [];

  for (const finding of findings) {
    const key = `${finding.rule}::${finding.file}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const points = SEVERITY_WEIGHTS[finding.severity];
    deductions.push({
      rule: finding.rule,
      file: finding.file,
      severity: finding.severity,
      points,
    });
  }

  const raw = deductions.reduce((sum, item) => sum + item.points, 0);
  let score = Math.max(0, 100 - raw);

  const hasCritical = findings.some((f) => f.severity === "critical");
  const hasHigh = findings.some((f) => f.severity === "high");
  if (hasCritical && score > 39) {
    score = 39;
    caps.push("Score capped at 39 because at least one Critical finding is present");
  } else if (hasHigh && score > 69) {
    score = 69;
    caps.push("Score capped at 69 because at least one High finding is present");
  }

  return {
    base: 100,
    deductions,
    caps,
    score,
    risk: riskFromScore(score, hasCritical, hasHigh),
  };
}

export function riskFromScore(score: number, hasCritical: boolean, hasHigh: boolean): RiskLevel {
  if (hasCritical || score < 40) return "CRITICAL";
  if (hasHigh || score < 70) return "HIGH";
  if (score < 90) return "MODERATE";
  return "LOW";
}

export function summarize(findings: Finding[]): {
  critical: number;
  high: number;
  medium: number;
  info: number;
  total: number;
} {
  const summary = { critical: 0, high: 0, medium: 0, info: 0, total: findings.length };
  for (const finding of findings) {
    summary[finding.severity] += 1;
  }
  return summary;
}
