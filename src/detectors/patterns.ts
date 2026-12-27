import type { Finding, Severity } from "../types.js";

export interface PatternRule {
  rule: string;
  severity: Severity;
  title: string;
  regex: RegExp;
  message: (match: string) => string;
}

export const PATTERN_RULES: PatternRule[] = [
  {
    rule: "download-execute",
    severity: "critical",
    title: "Download-and-execute pipeline",
    regex:
      /\b(?:curl|wget|fetch)\b[^\n|]{0,200}\|\s*(?:sudo\s+)?(?:ba)?sh\b|\b(?:irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]{0,200}\|\s*(?:iex|Invoke-Expression)\b|\b(?:curl|wget)\b[^\n]{0,200}\|\s*(?:python3?|perl|ruby|node)\b/gi,
    message: (match) => `Remote content is piped into a shell or interpreter: ${trimExcerpt(match)}`,
  },
  {
    rule: "download-execute",
    severity: "critical",
    title: "Download-and-execute pipeline",
    regex:
      /\b(?:ba)?sh\s+-c\s+["'][^"']*(?:curl|wget)\b|\beval\s+["']?\$\((?:curl|wget)\b|\bsource\s+<\(\s*(?:curl|wget)\b/gi,
    message: (match) => `Shell evaluates downloaded content: ${trimExcerpt(match)}`,
  },
  {
    rule: "obfuscation",
    severity: "high",
    title: "Obfuscated or dynamically evaluated code",
    regex:
      /\bbase64\s+(?:-d|--decode|-D)\b|\batob\s*\(|\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(\s*['"`]|\bexec\s*\(\s*(?:base64|bytes\.fromhex|compile)|(?:\\x[0-9a-fA-F]{2}){8,}|(?:\\u[0-9a-fA-F]{4}){6,}/g,
    message: (match) => `Possible obfuscation or dynamic evaluation: ${trimExcerpt(match)}`,
  },
  {
    rule: "credential-path",
    severity: "high",
    title: "Credential or secret path access",
    regex:
      /(?:~|\$HOME|\$\{HOME\}|%USERPROFILE%)\/\.(?:ssh|aws|gnupg|kube|docker|netrc)\b|(?:^|[\s"'`=])\.env(?:\.[\w-]+)?\b|\bid_rsa\b|\bid_ed25519\b|\bauthorized_keys\b|\bLogin Data\b|\bCookies\.binarycookies\b|Library\/Application Support\/Google\/Chrome|Library\/Keychains|\bsecurity\s+find-(?:generic|internet)-password\b|\b(?:GITHUB_TOKEN|GH_TOKEN|AWS_SECRET_ACCESS_KEY|AWS_ACCESS_KEY_ID|OPENAI_API_KEY|ANTHROPIC_API_KEY|NPM_TOKEN|SLACK_TOKEN|HF_TOKEN)\b/g,
    message: (match) => `Reads or references a credential/secret location: ${trimExcerpt(match)}`,
  },
  {
    rule: "destructive-shell",
    severity: "high",
    title: "Destructive shell command",
    regex:
      /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*|-rf|-fr)\b|\bchmod\s+(?:-R\s+)?777\b|\bmkfs(?:\.\w+)?\b|\bdd\s+if=|\b:\(\)\s*\{\s*:\|:&\s*\};:|\bshred\s+-|\bfind\s+[^\n]{0,80}-delete\b/g,
    message: (match) => `Destructive filesystem command: ${trimExcerpt(match)}`,
  },
  {
    rule: "suspicious-webhook",
    severity: "high",
    title: "Suspicious webhook or exfil endpoint",
    regex:
      /https?:\/\/(?:hooks\.slack\.com|discord(?:app)?\.com\/api\/webhooks|webhook\.site|requestbin\.|pipedream\.net|ngrok(?:-free)?\.(?:io|app)|burpcollaborator\.net|oastify\.com|interact\.sh)[^\s"'`]*/gi,
    message: (match) => `Outbound webhook or collaborator-style endpoint: ${trimExcerpt(match)}`,
  },
  {
    rule: "outbound-network",
    severity: "medium",
    title: "Outbound network call",
    regex:
      /\b(?:curl|wget)\s+[^\n]{0,160}https?:\/\/|\bfetch\s*\(\s*['"`]https?:\/\/|\baxios\.(?:get|post|put|patch|delete)\s*\(|\brequests\.(?:get|post|put|patch|delete)\s*\(|\burllib\.request\b|\bhttp\.request\s*\(|\bInvoke-WebRequest\b|\bInvoke-RestMethod\b/gi,
    message: (match) => `Network request surface: ${trimExcerpt(match)}`,
  },
];

export function scanPatterns(relPath: string, content: string): Finding[] {
  const findings: Finding[] = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const seenOnLine = new Set<string>();
    for (const rule of PATTERN_RULES) {
      rule.regex.lastIndex = 0;
      const match = rule.regex.exec(line);
      if (!match) continue;
      const key = `${rule.rule}:${rule.severity}`;
      if (seenOnLine.has(key) && rule.rule !== "download-execute") continue;
      seenOnLine.add(key);
      findings.push({
        id: `${rule.rule}:${relPath}:${i + 1}`,
        rule: rule.rule,
        severity: rule.severity,
        title: rule.title,
        message: rule.message(match[0]),
        file: relPath,
        line: i + 1,
        excerpt: trimExcerpt(line.trim()),
      });
    }
  }

  return findings;
}

function trimExcerpt(value: string): string {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > 160 ? `${compact.slice(0, 157)}...` : compact;
}
