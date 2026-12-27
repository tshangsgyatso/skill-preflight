import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { main } from "../src/cli.js";
import { inspectDirectory } from "../src/inspect.js";
import { renderJson } from "../src/report/json.js";
import { renderMarkdown } from "../src/report/markdown.js";
import { renderTerminal } from "../src/report/terminal.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clean = path.join(root, "fixtures/clean-skill");
const risky = path.join(root, "fixtures/download-execute");

describe("reporters", () => {
  it("renders terminal, json, and markdown reports", async () => {
    const report = await inspectDirectory(clean, {
      target: "fixtures/clean-skill",
      kind: "local",
      now: () => new Date("2026-12-27T00:00:00.000Z"),
    });
    process.env.NO_COLOR = "1";
    const terminal = renderTerminal(report);
    const json = renderJson(report);
    const markdown = renderMarkdown(report);

    expect(terminal).toContain("SCORE");
    expect(terminal).toContain("100");
    expect(JSON.parse(json).score).toBe(100);
    expect(markdown).toContain("# skill-preflight report");
    expect(markdown).toContain("**Score:** 100 / 100");
  });
});

describe("CLI", () => {
  it("prints help and version", async () => {
    const help = await capture(() => main(["--help"]));
    expect(help.code).toBe(0);
    expect(help.stdout).toContain("See what an Agent Skill will run");
    const version = await capture(() => main(["--version"]));
    expect(version.code).toBe(0);
    expect(version.stdout.trim()).toBe("0.1.0");
  });

  it("returns 1 when the target is missing", async () => {
    const result = await capture(() => main([]));
    expect(result.code).toBe(1);
  });

  it("scans a local fixture as JSON", async () => {
    const result = await capture(() => main([clean, "--format", "json", "--no-color"]));
    expect(result.code).toBe(0);
    const report = JSON.parse(result.stdout) as { score: number; tool: string };
    expect(report.tool).toBe("skill-preflight");
    expect(report.score).toBe(100);
  });

  it("exits 2 when --fail-under is not met", async () => {
    const result = await capture(() =>
      main([risky, "--format", "json", "--fail-under", "70", "--no-color"]),
    );
    expect(result.code).toBe(2);
  });

  it("runs the built binary when dist exists", () => {
    const built = path.join(root, "dist/cli.js");
    const result = spawnSync(process.execPath, [built, clean, "--format", "markdown", "--no-color"], {
      encoding: "utf8",
    });
    if (result.error || result.stderr.includes("Cannot find module")) {
      return;
    }
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("skill-preflight report");
  });
});

async function capture(fn: () => Promise<number>): Promise<{ code: number; stdout: string; stderr: string }> {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const originalOut = process.stdout.write.bind(process.stdout);
  const originalErr = process.stderr.write.bind(process.stderr);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdout.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderr.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  try {
    const code = await fn();
    return { code, stdout: stdout.join(""), stderr: stderr.join("") };
  } finally {
    process.stdout.write = originalOut;
    process.stderr.write = originalErr;
  }
}
