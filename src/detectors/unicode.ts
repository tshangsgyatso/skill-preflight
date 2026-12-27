import type { Finding } from "../types.js";

const ZERO_WIDTH = new Set([
  0x200b, 0x200c, 0x200d, 0x2060, 0xfeff, 0x180e,
]);

const BIDI = new Set([
  0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
]);

export function scanHiddenUnicode(relPath: string, content: string): Finding[] {
  const findings: Finding[] = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const hits: Array<{ kind: string; code: string; severity: "critical" | "high" }> = [];

    for (const char of line) {
      const cp = char.codePointAt(0);
      if (cp === undefined) continue;
      if (BIDI.has(cp)) {
        hits.push({ kind: "bidi override", code: formatCp(cp), severity: "critical" });
      } else if (ZERO_WIDTH.has(cp)) {
        hits.push({ kind: "zero-width character", code: formatCp(cp), severity: "high" });
      } else if (cp >= 0xe0000 && cp <= 0xe007f) {
        hits.push({ kind: "Unicode tag character", code: formatCp(cp), severity: "critical" });
      }
    }

    if (hits.length === 0) continue;

    const worst = hits.some((h) => h.severity === "critical") ? "critical" : "high";
    const unique = [...new Set(hits.map((h) => `${h.kind} ${h.code}`))];
    findings.push({
      id: `hidden-unicode:${relPath}:${i + 1}`,
      rule: "hidden-unicode",
      severity: worst,
      title: "Hidden or bidirectional Unicode",
      message: `Invisible or directional characters can hide instructions from reviewers: ${unique.join(", ")}`,
      file: relPath,
      line: i + 1,
      excerpt: visualizeInvisible(line),
    });
  }

  return findings;
}

function formatCp(cp: number): string {
  return `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
}

function visualizeInvisible(line: string): string {
  let out = "";
  for (const char of line) {
    const cp = char.codePointAt(0) ?? 0;
    if (ZERO_WIDTH.has(cp) || BIDI.has(cp) || (cp >= 0xe0000 && cp <= 0xe007f)) {
      out += `<${formatCp(cp)}>`;
    } else {
      out += char;
    }
  }
  const compact = out.trim();
  return compact.length > 160 ? `${compact.slice(0, 157)}...` : compact;
}
