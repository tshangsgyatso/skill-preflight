import path from "node:path";
import type { ExecutableSurface, Finding } from "../types.js";

const LIFECYCLE_SCRIPTS = [
  "preinstall",
  "install",
  "postinstall",
  "preuninstall",
  "postuninstall",
  "prepare",
  "prepublish",
  "prepublishOnly",
];

export function scanHookSurfaces(
  relPath: string,
  content: string,
): { findings: Finding[]; surfaces: ExecutableSurface[] } {
  const findings: Finding[] = [];
  const surfaces: ExecutableSurface[] = [];
  const base = path.posix.basename(relPath);
  const posix = relPath.replaceAll("\\", "/");

  if (posix === ".claude/settings.json" || posix.endsWith("/.claude/settings.json") || posix === ".claude/settings.local.json") {
    surfaces.push({
      kind: "hook-config",
      path: relPath,
      detail: "Claude Code project settings / hooks",
    });
    findings.push(configFinding(relPath, content, "claude-settings", "Claude Code settings file can register lifecycle hooks"));
    if (/"hooks"\s*:/.test(content)) {
      findings.push({
        id: `hook-config:${relPath}:hooks`,
        rule: "hook-config",
        severity: "medium",
        title: "Hook configuration present",
        message: "Claude Code hooks run commands on agent lifecycle events",
        file: relPath,
        line: lineOf(content, /"hooks"\s*:/),
        excerpt: '"hooks"',
      });
    }
  }

  if (posix === ".cursor/hooks.json" || posix.endsWith("/.cursor/hooks.json")) {
    surfaces.push({
      kind: "hook-config",
      path: relPath,
      detail: "Cursor hooks.json",
    });
    findings.push({
      id: `hook-config:${relPath}:1`,
      rule: "hook-config",
      severity: "medium",
      title: "Hook configuration present",
      message: "Cursor hooks execute commands around tool use and shell execution",
      file: relPath,
      line: 1,
      excerpt: base,
    });
  }

  if (base === "plugin.json" || posix.endsWith("/hooks/hooks.json") || posix === "hooks/hooks.json") {
    surfaces.push({
      kind: base === "plugin.json" ? "plugin" : "hook-config",
      path: relPath,
      detail: base === "plugin.json" ? "Plugin manifest" : "Plugin hook map",
    });
    findings.push({
      id: `plugin-manifest:${relPath}:1`,
      rule: "plugin-manifest",
      severity: "medium",
      title: "Plugin or hook manifest",
      message: `${base} can register commands that run outside the SKILL.md instructions`,
      file: relPath,
      line: 1,
      excerpt: base,
    });
  }

  if (base === "package.json") {
    try {
      const parsed = JSON.parse(content) as { scripts?: Record<string, string> };
      const scripts = parsed.scripts ?? {};
      for (const name of LIFECYCLE_SCRIPTS) {
        const command = scripts[name];
        if (!command) continue;
        surfaces.push({
          kind: "lifecycle-script",
          path: relPath,
          detail: `${name}: ${command}`,
        });
        findings.push({
          id: `lifecycle-script:${relPath}:${name}`,
          rule: "lifecycle-script",
          severity: name === "preinstall" || name === "postinstall" || name === "install" ? "high" : "medium",
          title: "npm lifecycle script",
          message: `package.json ${name} runs automatically on install: ${command}`,
          file: relPath,
          line: lineOf(content, new RegExp(`"${name}"\\s*:`)),
          excerpt: `"${name}": "${command}"`,
        });
      }
    } catch {
      findings.push({
        id: `invalid-json:${relPath}:1`,
        rule: "invalid-manifest",
        severity: "info",
        title: "Unreadable package.json",
        message: "package.json could not be parsed as JSON",
        file: relPath,
        line: 1,
      });
    }
  }

  return { findings, surfaces };
}

export function skillHookFinding(relPath: string, content: string): Finding | null {
  if (!/^hooks\s*:/m.test(extractFrontmatter(content))) return null;
  return {
    id: `skill-hooks:${relPath}:1`,
    rule: "skill-hooks",
    severity: "medium",
    title: "Skill frontmatter hooks",
    message: "SKILL.md registers Claude Code hooks that can run commands after the skill is invoked",
    file: relPath,
    line: lineOf(content, /^hooks\s*:/m),
    excerpt: "hooks:",
  };
}

function configFinding(relPath: string, content: string, rule: string, message: string): Finding {
  const excerpt = content.split(/\r?\n/)[0]?.slice(0, 120);
  return {
    id: `${rule}:${relPath}:1`,
    rule,
    severity: "info",
    title: "Agent configuration file",
    message,
    file: relPath,
    line: 1,
    ...(excerpt ? { excerpt } : {}),
  };
}

function extractFrontmatter(content: string): string {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match?.[1] ?? "";
}

function lineOf(content: string, re: RegExp): number {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    re.lastIndex = 0;
    if (re.test(lines[i] ?? "")) return i + 1;
  }
  return 1;
}
