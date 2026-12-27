import path from "node:path";
import { scanHookSurfaces, skillHookFinding } from "./detectors/hooks.js";
import { scanManifest } from "./detectors/manifest.js";
import { scanPatterns } from "./detectors/patterns.js";
import { scanHiddenUnicode } from "./detectors/unicode.js";
import { isProbablyText, readTextFile, toPosix, walkFiles } from "./fs-walk.js";
import { resolveTarget } from "./resolve.js";
import { scoreFindings, summarize } from "./score.js";
import { discoverSkillManifests } from "./skill.js";
import type { ExecutableSurface, Finding, InspectOptions, InspectReport } from "./types.js";
import { VERSION } from "./version.js";

export async function inspect(options: InspectOptions): Promise<InspectReport> {
  const started = Date.now();
  const resolveOpts: { fetchImpl?: typeof fetch; githubToken?: string; skill?: string } = {};
  if (options.fetchImpl) resolveOpts.fetchImpl = options.fetchImpl;
  if (options.githubToken) resolveOpts.githubToken = options.githubToken;
  if (options.skill) resolveOpts.skill = options.skill;

  const resolved = await resolveTarget(options.target, resolveOpts);
  try {
    const report = await inspectDirectory(resolved.localPath, {
      target: options.target,
      kind: resolved.kind,
      now: options.now ?? (() => new Date()),
    });
    report.durationMs = Date.now() - started;
    return report;
  } finally {
    if (resolved.cleanup) await resolved.cleanup();
  }
}

export async function inspectDirectory(
  root: string,
  meta: { target: string; kind: InspectReport["kind"]; now: () => Date },
): Promise<InspectReport> {
  const walked = await walkFiles(root);
  const loaded: Array<{ relPath: string; content: string | null }> = [];

  for (const file of walked) {
    if (file.isSymlink) {
      loaded.push({ relPath: file.relPath, content: null });
      continue;
    }
    if (!isProbablyText(file.relPath)) {
      loaded.push({ relPath: file.relPath, content: null });
      continue;
    }
    const content = await readTextFile(file.absPath, file.size);
    loaded.push({ relPath: file.relPath, content });
  }

  const manifests = discoverSkillManifests(loaded);
  const findings: Finding[] = [];
  const surfaces: ExecutableSurface[] = [];

  const manifestScan = scanManifest(
    walked.map((f) => f.relPath),
    manifests,
  );
  findings.push(...manifestScan.findings);
  surfaces.push(...manifestScan.surfaces);

  for (const file of walked) {
    if (file.isSymlink) {
      findings.push({
        id: `symlink:${file.relPath}:1`,
        rule: "symlink",
        severity: "medium",
        title: "Symbolic link in skill package",
        message: "Symlinks can point outside the skill directory; skill-preflight does not follow them",
        file: file.relPath,
        line: 1,
      });
    }
  }

  for (const file of loaded) {
    if (file.content === null) continue;
    findings.push(...scanPatterns(file.relPath, file.content));
    findings.push(...scanHiddenUnicode(file.relPath, file.content));
    const hooks = scanHookSurfaces(file.relPath, file.content);
    findings.push(...hooks.findings);
    surfaces.push(...hooks.surfaces);
    if (path.posix.basename(file.relPath) === "SKILL.md") {
      const hookFinding = skillHookFinding(file.relPath, file.content);
      if (hookFinding) findings.push(hookFinding);
    }
  }

  findings.sort(compareFindings);
  const scoring = scoreFindings(findings);
  const skills = manifests.map((manifest) => ({
    name: manifest.name ?? path.posix.basename(path.posix.dirname(manifest.path) === "." ? meta.target : path.posix.dirname(manifest.path)),
    path: manifest.path,
  }));

  return {
    tool: "skill-preflight",
    version: VERSION,
    target: meta.target,
    resolvedPath: toPosix(root),
    kind: meta.kind,
    scannedAt: meta.now().toISOString(),
    durationMs: 0,
    skills,
    filesScanned: walked.length,
    score: scoring.score,
    risk: scoring.risk,
    scoring,
    findings,
    surfaces: dedupeSurfaces(surfaces),
    summary: summarize(findings),
  };
}

function compareFindings(a: Finding, b: Finding): number {
  const order = { critical: 0, high: 1, medium: 2, info: 3 };
  const sev = order[a.severity] - order[b.severity];
  if (sev !== 0) return sev;
  const file = a.file.localeCompare(b.file);
  if (file !== 0) return file;
  return a.line - b.line;
}

function dedupeSurfaces(surfaces: ExecutableSurface[]): ExecutableSurface[] {
  const seen = new Set<string>();
  const out: ExecutableSurface[] = [];
  for (const surface of surfaces) {
    const key = `${surface.kind}:${surface.path}:${surface.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(surface);
  }
  return out;
}
