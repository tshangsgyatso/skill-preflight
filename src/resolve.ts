import { stat } from "node:fs/promises";
import path from "node:path";
import { fetchGitHubSkill, parseGitHubTarget, parseSkillsShTarget } from "./github.js";
import type { ResolvedTarget } from "./types.js";

export async function resolveTarget(
  input: string,
  options: { fetchImpl?: typeof fetch; githubToken?: string; skill?: string } = {},
): Promise<ResolvedTarget> {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Missing target. Pass a local directory, GitHub URL, or skills.sh URL.");
  }

  const local = await asLocalDir(trimmed);
  if (local) {
    return { kind: "local", display: trimmed, localPath: local };
  }

  const skills = parseSkillsShTarget(trimmed);
  if (skills) {
    if (options.skill) skills.skill = options.skill;
    const fetched = await fetchGitHubSkill(skills, fetchOpts(options));
    return {
      kind: "skills.sh",
      display: trimmed,
      localPath: fetched.localPath,
      cleanup: fetched.cleanup,
    };
  }

  const github = parseGitHubTarget(trimmed);
  if (github) {
    if (options.skill) github.skill = options.skill;
    const fetched = await fetchGitHubSkill(github, fetchOpts(options));
    return {
      kind: "github",
      display: trimmed,
      localPath: fetched.localPath,
      cleanup: fetched.cleanup,
    };
  }

  throw new Error(
    `Could not resolve "${trimmed}". Use a local directory, GitHub URL, owner/repo, or skills.sh URL.`,
  );
}

async function asLocalDir(input: string): Promise<string | null> {
  const abs = path.resolve(input);
  try {
    const info = await stat(abs);
    if (info.isDirectory()) return abs;
    if (info.isFile() && path.basename(abs) === "SKILL.md") return path.dirname(abs);
    return null;
  } catch {
    return null;
  }
}

function fetchOpts(options: { fetchImpl?: typeof fetch; githubToken?: string }): {
  fetchImpl?: typeof fetch;
  githubToken?: string;
} {
  const out: { fetchImpl?: typeof fetch; githubToken?: string } = {};
  if (options.fetchImpl) out.fetchImpl = options.fetchImpl;
  if (options.githubToken) out.githubToken = options.githubToken;
  return out;
}
