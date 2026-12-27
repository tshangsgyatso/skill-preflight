import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { inspectDirectory } from "../src/inspect.js";

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");

async function scan(name: string) {
  return inspectDirectory(path.join(fixtures, name), {
    target: `fixtures/${name}`,
    kind: "local",
    now: () => new Date("2026-12-27T00:00:00.000Z"),
  });
}

describe("fixture scans", () => {
  it("scores a clean skill at 100", async () => {
    const report = await scan("clean-skill");
    expect(report.score).toBe(100);
    expect(report.risk).toBe("LOW");
    expect(report.findings).toEqual([]);
    expect(report.skills[0]?.name).toBe("clean-skill");
  });

  it("flags unreferenced scripts", async () => {
    const report = await scan("unreferenced-script");
    expect(report.findings.some((f) => f.rule === "unreferenced-script")).toBe(true);
    expect(report.score).toBeLessThan(100);
  });

  it("flags Claude hook configs", async () => {
    const report = await scan("hook-config");
    expect(report.findings.some((f) => f.rule === "hook-config")).toBe(true);
    expect(report.surfaces.some((s) => s.kind === "hook-config")).toBe(true);
  });

  it("flags Cursor hooks", async () => {
    const report = await scan("cursor-hooks");
    expect(report.findings.some((f) => f.rule === "hook-config")).toBe(true);
  });

  it("flags hidden Unicode", async () => {
    const report = await scan("hidden-unicode");
    expect(report.findings.some((f) => f.rule === "hidden-unicode")).toBe(true);
    expect(report.risk).toBe("CRITICAL");
  });

  it("flags credential paths", async () => {
    const report = await scan("credential-paths");
    expect(report.findings.some((f) => f.rule === "credential-path")).toBe(true);
    expect(report.score).toBeLessThanOrEqual(69);
  });

  it("flags obfuscation", async () => {
    const report = await scan("obfuscation");
    expect(report.findings.some((f) => f.rule === "obfuscation")).toBe(true);
  });

  it("flags download-and-execute", async () => {
    const report = await scan("download-execute");
    expect(report.findings.some((f) => f.rule === "download-execute")).toBe(true);
    expect(report.risk).toBe("CRITICAL");
    expect(report.score).toBeLessThanOrEqual(39);
  });

  it("flags destructive commands", async () => {
    const report = await scan("destructive");
    expect(report.findings.some((f) => f.rule === "destructive-shell")).toBe(true);
  });

  it("flags npm lifecycle scripts", async () => {
    const report = await scan("lifecycle-scripts");
    expect(report.findings.some((f) => f.rule === "lifecycle-script")).toBe(true);
  });

  it("flags bundled node_modules", async () => {
    const report = await scan("bundled-node-modules");
    expect(report.findings.some((f) => f.rule === "bundled-node-modules")).toBe(true);
  });

  it("flags SKILL.md frontmatter hooks", async () => {
    const report = await scan("skill-hooks");
    expect(report.findings.some((f) => f.rule === "skill-hooks")).toBe(true);
  });
});
