import path from "node:path";
import type { SkillManifest } from "./types.js";
import { toPosix } from "./fs-walk.js";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

export function parseSkillManifest(relPath: string, content: string): SkillManifest {
  const referenced = new Set<string>();
  let name: string | undefined;
  let description: string | undefined;
  let hasHooksFrontmatter = false;

  const fm = content.match(FRONTMATTER_RE);
  const body = fm ? content.slice(fm[0].length) : content;
  if (fm?.[1]) {
    const yaml = fm[1];
    name = readYamlScalar(yaml, "name");
    description = readYamlScalar(yaml, "description");
    hasHooksFrontmatter = /^hooks\s*:/m.test(yaml);
    collectPathMentions(yaml, referenced);
  }

  collectPathMentions(body, referenced);

  const skillDir = toPosix(path.posix.dirname(relPath));
  const referencedFiles = [...referenced]
    .map((ref) => normalizeSkillRef(ref, skillDir === "." ? "" : skillDir))
    .filter((ref): ref is string => Boolean(ref));

  return {
    path: relPath,
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    referencedFiles: unique(referencedFiles),
    hasHooksFrontmatter,
  };
}

function readYamlScalar(yaml: string, key: string): string | undefined {
  const re = new RegExp(`^${key}\\s*:\\s*(.*)$`, "m");
  const match = yaml.match(re);
  if (!match?.[1]) return undefined;
  return match[1].trim().replace(/^['"]|['"]$/g, "");
}

function collectPathMentions(text: string, into: Set<string>): void {
  const patterns = [
    /\[[^\]]*]\(([^)\s]+)\)/g,
    /`([^`\n]+)`/g,
    /(?:^|[\s"'=(])((?:\.{1,2}\/)?(?:[\w.-]+\/)+[\w./-]+\.[A-Za-z0-9]+)/g,
    /(?:^|[\s"'=(])((?:scripts|references|assets|hooks)\/[\w./-]+)/g,
  ];

  for (const re of patterns) {
    for (const match of text.matchAll(re)) {
      const raw = match[1];
      if (raw) into.add(raw.trim());
    }
  }
}

function normalizeSkillRef(ref: string, skillDir: string): string | null {
  if (!ref || ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("#")) {
    return null;
  }
  if (ref.startsWith("mailto:")) return null;
  const cleaned = ref.replace(/^\.\//, "").split("#")[0]?.split("?")[0] ?? "";
  if (!cleaned || cleaned.includes(" ")) return null;
  if (!/[./]/.test(cleaned) && !cleaned.includes("/")) {
    // bare filenames like install.sh still count
    if (!/\.[A-Za-z0-9]+$/.test(cleaned)) return null;
  }
  const joined = skillDir ? path.posix.normalize(`${skillDir}/${cleaned}`) : path.posix.normalize(cleaned);
  if (joined.startsWith("..")) return null;
  return joined;
}

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

export function discoverSkillManifests(
  files: Array<{ relPath: string; content: string | null }>,
): SkillManifest[] {
  const manifests: SkillManifest[] = [];
  for (const file of files) {
    if (path.posix.basename(file.relPath) !== "SKILL.md" || file.content === null) continue;
    manifests.push(parseSkillManifest(file.relPath, file.content));
  }
  return manifests;
}
