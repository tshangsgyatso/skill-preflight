import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

const SKIP_DIRS = new Set([".git", ".hg", ".svn", ".skill-preflight-cache"]);

const TEXT_EXTENSIONS = new Set([
  ".md",
  ".txt",
  ".json",
  ".yml",
  ".yaml",
  ".toml",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".py",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".rb",
  ".go",
  ".rs",
  ".php",
  ".pl",
  ".r",
  ".lua",
  ".env",
  ".ini",
  ".cfg",
  ".conf",
  ".xml",
  ".html",
  ".css",
  ".svg",
  ".csv",
]);

const MAX_FILE_BYTES = 1_000_000;

export interface WalkedFile {
  absPath: string;
  relPath: string;
  size: number;
  isSymlink: boolean;
}

export async function walkFiles(root: string): Promise<WalkedFile[]> {
  const out: WalkedFile[] = [];
  await walk(root, root, out);
  out.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return out;
}

async function walk(root: string, current: string, out: WalkedFile[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(current, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const absPath = path.join(current, entry.name);
    const relPath = toPosix(path.relative(root, absPath));

    let stats;
    try {
      stats = await lstat(absPath);
    } catch {
      continue;
    }

    if (stats.isSymbolicLink()) {
      out.push({
        absPath,
        relPath,
        size: stats.size,
        isSymlink: true,
      });
      continue;
    }

    if (stats.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      await walk(root, absPath, out);
      continue;
    }

    if (stats.isFile()) {
      out.push({
        absPath,
        relPath,
        size: stats.size,
        isSymlink: false,
      });
    }
  }
}

export function isProbablyText(relPath: string): boolean {
  const base = path.posix.basename(relPath);
  if (base === "SKILL.md" || base === "Dockerfile" || base === "Makefile") {
    return true;
  }
  if (base.startsWith(".env")) return true;
  const ext = path.posix.extname(relPath).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return true;
  if (!ext && !base.includes(".")) return true;
  return false;
}

export async function readTextFile(absPath: string, size: number): Promise<string | null> {
  if (size > MAX_FILE_BYTES) return null;
  try {
    const buf = await readFile(absPath);
    if (buf.includes(0)) return null;
    return buf.toString("utf8");
  } catch {
    return null;
  }
}

export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

export const EXECUTABLE_EXTENSIONS = new Set([
  ".sh",
  ".bash",
  ".zsh",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".py",
  ".rb",
  ".ps1",
  ".pl",
  ".php",
]);
