import { mkdtemp, mkdir, writeFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { extractTarGz } from "./tar.js";
import { TOOL_NAME, VERSION } from "./version.js";

const MAX_DOWNLOAD = 40 * 1024 * 1024;

export interface GitHubRef {
  owner: string;
  repo: string;
  ref?: string;
  subdir?: string;
  skill?: string;
}

export function parseGitHubTarget(input: string): GitHubRef | null {
  const trimmed = input.trim().replace(/\.git$/, "");

  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?\/?$/i,
  );
  if (urlMatch) {
    const owner = urlMatch[1];
    const repo = urlMatch[2];
    if (!owner || !repo) return null;
    const result: GitHubRef = { owner, repo };
    if (urlMatch[3]) result.ref = urlMatch[3];
    if (urlMatch[4]) result.subdir = decodeURIComponent(urlMatch[4].replace(/\/SKILL\.md$/i, ""));
    return result;
  }

  const short = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/([A-Za-z0-9_.-]+))?$/);
  if (short?.[1] && short[2] && !trimmed.includes("\\") && !trimmed.startsWith(".")) {
    const result: GitHubRef = { owner: short[1], repo: short[2] };
    if (short[3]) result.skill = short[3];
    return result;
  }

  return null;
}

export function parseSkillsShTarget(input: string): GitHubRef | null {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?skills\.sh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/([A-Za-z0-9_.-]+))?\/?$/i,
  );
  if (urlMatch?.[1] && urlMatch[2]) {
    const result: GitHubRef = { owner: urlMatch[1], repo: urlMatch[2] };
    if (urlMatch[3]) result.skill = urlMatch[3];
    return result;
  }
  return null;
}

export async function fetchGitHubSkill(
  spec: GitHubRef,
  options: { fetchImpl?: typeof fetch; githubToken?: string } = {},
): Promise<{ localPath: string; cleanup: () => Promise<void> }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": `${TOOL_NAME}/${VERSION}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = options.githubToken ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  const ref = spec.ref ?? (await resolveDefaultBranch(spec, fetchImpl, headers));
  const tarballUrl = `https://codeload.github.com/${spec.owner}/${spec.repo}/tar.gz/${encodeURIComponent(ref)}`;
  const response = await fetchImpl(tarballUrl, { headers: { "User-Agent": headers["User-Agent"] ?? TOOL_NAME } });
  if (!response.ok) {
    throw new Error(`Failed to download ${spec.owner}/${spec.repo}@${ref}: HTTP ${response.status}`);
  }

  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length > MAX_DOWNLOAD) {
    throw new Error(`Tarball for ${spec.owner}/${spec.repo} exceeds ${MAX_DOWNLOAD} bytes`);
  }

  const entries = extractTarGz(buf);
  const tmp = await mkdtemp(path.join(os.tmpdir(), "skill-preflight-"));
  const rootPrefix = commonRoot(entries.map((e) => e.name));

  for (const entry of entries) {
    if (entry.type !== "file") continue;
    const relative = rootPrefix && entry.name.startsWith(`${rootPrefix}/`)
      ? entry.name.slice(rootPrefix.length + 1)
      : entry.name;
    if (!relative) continue;
    const dest = path.join(tmp, relative);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, entry.data);
  }

  let localPath = tmp;
  if (spec.subdir) {
    localPath = path.join(tmp, spec.subdir);
    try {
      const info = await stat(localPath);
      if (!info.isDirectory()) {
        throw new Error("not a directory");
      }
    } catch {
      await rm(tmp, { recursive: true, force: true });
      throw new Error(`Path "${spec.subdir}" was not found in ${spec.owner}/${spec.repo}@${ref}`);
    }
  } else if (spec.skill) {
    const found = await findSkillDir(tmp, spec.skill);
    if (!found) {
      await rm(tmp, { recursive: true, force: true });
      throw new Error(`Skill "${spec.skill}" was not found in ${spec.owner}/${spec.repo}`);
    }
    localPath = found;
  }

  return {
    localPath,
    cleanup: async () => {
      await rm(tmp, { recursive: true, force: true });
    },
  };
}

async function resolveDefaultBranch(
  spec: GitHubRef,
  fetchImpl: typeof fetch,
  headers: Record<string, string>,
): Promise<string> {
  const response = await fetchImpl(`https://api.github.com/repos/${spec.owner}/${spec.repo}`, { headers });
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`GitHub repository ${spec.owner}/${spec.repo} was not found`);
    }
    return "main";
  }
  const json = (await response.json()) as { default_branch?: string };
  return json.default_branch || "main";
}

function commonRoot(names: string[]): string | null {
  const relevant = names.filter(
    (name) => name.length > 0 && name !== "pax_global_header" && !name.startsWith("pax_global_header/"),
  );
  const first = relevant.find((name) => name.includes("/")) ?? relevant[0];
  if (!first) return null;
  const root = first.split("/")[0];
  if (!root) return null;
  return relevant.every((name) => name === root || name.startsWith(`${root}/`)) ? root : null;
}

async function findSkillDir(root: string, skill: string): Promise<string | null> {
  const { walkFiles, readTextFile } = await import("./fs-walk.js");
  const { parseSkillManifest } = await import("./skill.js");
  const files = await walkFiles(root);
  const needle = skill.toLowerCase();

  for (const file of files) {
    if (path.posix.basename(file.relPath) !== "SKILL.md") continue;
    const dir = path.posix.dirname(file.relPath);
    const dirName = path.posix.basename(dir === "." ? root : dir).toLowerCase();
    if (dirName === needle) return path.join(root, dir === "." ? "" : dir);
    const content = await readTextFile(file.absPath, file.size);
    if (!content) continue;
    const manifest = parseSkillManifest(file.relPath, content);
    if (manifest.name?.toLowerCase() === needle) {
      return path.join(root, dir === "." ? "" : dir);
    }
  }
  return null;
}
