import { color, riskBadge, severityColor } from "../colors.js";
import type { InspectReport } from "../types.js";

export function renderTerminal(report: InspectReport): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(`${color.bold("skill-preflight")}  ${color.dim(`v${report.version}`)}`);
  lines.push(`${color.dim("Target")}   ${report.target}`);
  if (report.skills.length === 1 && report.skills[0]) {
    lines.push(`${color.dim("Skill")}    ${report.skills[0].name}`);
  } else if (report.skills.length > 1) {
    lines.push(`${color.dim("Skills")}   ${report.skills.map((s) => s.name).join(", ")}`);
  }
  lines.push(
    `${color.dim("Scan")}     ${report.filesScanned} files  ·  ${report.durationMs} ms  ·  zero execution`,
  );
  lines.push("");
  lines.push(
    `  ${color.bold("SCORE")}  ${scoreColor(report.score)}  ${color.dim("/ 100")}     ${riskBadge(report.risk)}`,
  );
  lines.push("");

  lines.push(color.bold("  Findings"));
  if (report.findings.length === 0) {
    lines.push(`  ${color.green("No findings. Package looks quiet under static inspection.")}`);
  } else {
    lines.push(
      `  ${pad("SEV", 10)}${pad("FILE:LINE", 36)}${pad("RULE", 22)}DETAIL`,
    );
    lines.push(`  ${color.dim("─".repeat(92))}`);
    for (const finding of report.findings) {
      const loc = `${finding.file}:${finding.line}`;
      lines.push(
        `  ${pad(severityColor(finding.severity, finding.severity.toUpperCase()), 10, finding.severity.toUpperCase())}${pad(loc, 36)}${pad(finding.rule, 22)}${finding.title}`,
      );
      if (finding.excerpt) {
        lines.push(`  ${" ".repeat(10)}${color.dim(finding.excerpt)}`);
      }
    }
  }
  lines.push("");

  lines.push(color.bold("  Surfaces"));
  if (report.surfaces.length === 0) {
    lines.push(`  ${color.dim("No executable scripts, hooks, or lifecycle installs detected.")}`);
  } else {
    for (const surface of report.surfaces) {
      lines.push(`  • ${surface.kind}  ${surface.path}  ${color.dim(surface.detail)}`);
    }
  }
  lines.push("");

  lines.push(color.bold("  Scoring"));
  lines.push(
    `  ${color.dim("100 − unique rule/file deductions (C40 / H18 / M8 / I2). Critical caps at 39; High caps at 69.")}`,
  );
  if (report.scoring.caps.length > 0) {
    for (const cap of report.scoring.caps) {
      lines.push(`  ${color.yellow(cap)}`);
    }
  }
  lines.push("");
  lines.push(
    `  ${report.summary.total} findings  ·  ${report.summary.critical} critical  ·  ${report.summary.high} high  ·  ${report.summary.medium} medium  ·  ${report.summary.info} info`,
  );
  lines.push("");
  return lines.join("\n");
}

function scoreColor(score: number): string {
  const text = String(score).padStart(3, " ");
  if (score < 40) return color.red(color.bold(text));
  if (score < 70) return color.magenta(color.bold(text));
  if (score < 90) return color.yellow(color.bold(text));
  return color.green(color.bold(text));
}

function pad(text: string, width: number, raw = text): string {
  const visible = raw.length;
  if (visible >= width) return `${text} `;
  return text + " ".repeat(width - visible);
}
