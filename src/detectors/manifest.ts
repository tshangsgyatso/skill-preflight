import path from "node:path";
import { EXECUTABLE_EXTENSIONS } from "../fs-walk.js";
import type { ExecutableSurface, Finding, SkillManifest } from "../types.js";

export function scanManifest(
  files: string[],
  manifests: SkillManifest[],
): { findings: Finding[]; surfaces: ExecutableSurface[] } {
  const findings: Finding[] = [];
  const surfaces: ExecutableSurface[] = [];
  const referenced = new Set(manifests.flatMap((m) => m.referencedFiles));

  if (manifests.length === 0) {
    findings.push({
      id: "missing-skill:SKILL.md:1",
      rule: "missing-skill",
      severity: "medium",
      title: "No SKILL.md found",
      message: "Target does not contain a SKILL.md manifest; scanning the directory as an unstructured skill package",
      file: ".",
      line: 1,
    });
  }

  const nodeModules = files.filter(
    (file) => file === "node_modules" || file.startsWith("node_modules/") || file.includes("/node_modules/"),
  );
  if (nodeModules.length > 0) {
    const marker = nodeModules[0] ?? "node_modules";
    surfaces.push({
      kind: "node_modules",
      path: "node_modules",
      detail: `${nodeModules.length} bundled node_modules paths`,
    });
    findings.push({
      id: "bundled-node-modules:node_modules:1",
      rule: "bundled-node-modules",
      severity: "high",
      title: "Bundled node_modules",
      message: "Skill package ships node_modules, which can hide install-time or runtime code from review",
      file: marker.includes("node_modules") ? marker.split("node_modules")[0] + "node_modules" : "node_modules",
      line: 1,
    });
  }

  for (const file of files) {
    const ext = path.posix.extname(file).toLowerCase();
    if (!EXECUTABLE_EXTENSIONS.has(ext)) continue;
    if (file.includes("/node_modules/") || file.startsWith("node_modules/")) continue;

    surfaces.push({
      kind: "script",
      path: file,
      detail: referenced.has(file) ? "referenced by SKILL.md" : "not referenced by SKILL.md",
    });

    if (manifests.length > 0 && !isReferenced(file, referenced, manifests)) {
      findings.push({
        id: `unreferenced-script:${file}:1`,
        rule: "unreferenced-script",
        severity: "medium",
        title: "Unreferenced executable script",
        message: `${file} is an executable script that SKILL.md never mentions`,
        file,
        line: 1,
      });
    }
  }

  for (const manifest of manifests) {
    for (const ref of manifest.referencedFiles) {
      if (!looksLikeLocalFile(ref)) continue;
      if (files.includes(ref)) continue;
      if (files.some((file) => file.endsWith(`/${ref}`) || file === ref)) continue;
      findings.push({
        id: `missing-reference:${manifest.path}:${ref}`,
        rule: "missing-reference",
        severity: "info",
        title: "Referenced file not found",
        message: `${manifest.path} references ${ref}, which is not in the package`,
        file: manifest.path,
        line: 1,
      });
    }

    if (manifest.hasHooksFrontmatter) {
      surfaces.push({
        kind: "skill-hooks",
        path: manifest.path,
        detail: "SKILL.md frontmatter hooks",
      });
    }
  }

  return { findings, surfaces };
}

function isReferenced(file: string, referenced: Set<string>, manifests: SkillManifest[]): boolean {
  if (referenced.has(file)) return true;
  const base = path.posix.basename(file);
  if (referenced.has(base)) return true;
  for (const manifest of manifests) {
    const dir = path.posix.dirname(manifest.path);
    if (dir !== "." && file.startsWith(`${dir}/`)) {
      const local = file.slice(dir.length + 1);
      if (referenced.has(local) || manifest.referencedFiles.includes(local)) return true;
    }
  }
  return false;
}

function looksLikeLocalFile(ref: string): boolean {
  if (/\.(?:zip|tar|tgz|gz)$/i.test(ref)) return false;
  if (ref.startsWith("skills/")) return false;
  if (
    ref.startsWith("scripts/") ||
    ref.startsWith("references/") ||
    ref.startsWith("assets/") ||
    ref.startsWith("hooks/") ||
    ref.startsWith("./")
  ) {
    return true;
  }
  return !ref.includes("/") && /\.(?:md|txt|sh|bash|js|mjs|cjs|ts|py|json|ya?ml)$/i.test(ref);
}
