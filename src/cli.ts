#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { inspect } from "./inspect.js";
import { renderJson } from "./report/json.js";
import { renderMarkdown } from "./report/markdown.js";
import { renderTerminal } from "./report/terminal.js";
import type { OutputFormat } from "./types.js";
import { VERSION } from "./version.js";

const HELP = `skill-preflight v${VERSION}
See what an Agent Skill will run before you install it.

Usage
  skill-preflight <github-url | skills.sh-url | local-dir> [options]

Targets
  ./my-skill
  https://github.com/owner/repo
  https://github.com/owner/repo/tree/main/skills/my-skill
  owner/repo
  https://skills.sh/owner/repo/skill-name

Options
  --format <terminal|json|markdown>   Output format (default: terminal)
  --fail-under <score>               Exit 2 when the score is below this value
  --skill <name>                     Select one skill inside a multi-skill repo
  --no-color                         Disable ANSI colors
  --help                             Show this help
  --version                          Print version

Exit codes
  0  scan completed (and score met --fail-under, if set)
  1  usage or runtime error
  2  score below --fail-under
`;

export async function main(argv = process.argv.slice(2)): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        format: { type: "string", default: "terminal" },
        "fail-under": { type: "string" },
        skill: { type: "string" },
        "no-color": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "v", default: false },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n\n${HELP}`);
    return 1;
  }

  if (parsed.values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (parsed.values.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }

  const target = parsed.positionals[0];
  if (!target) {
    process.stderr.write(`Missing target.\n\n${HELP}`);
    return 1;
  }

  const format = parsed.values.format as string;
  if (!isFormat(format)) {
    process.stderr.write(`Unknown format "${format}". Use terminal, json, or markdown.\n`);
    return 1;
  }

  if (parsed.values["no-color"]) {
    process.env.NO_COLOR = "1";
  }

  let failUnder: number | undefined;
  if (parsed.values["fail-under"] !== undefined) {
    failUnder = Number(parsed.values["fail-under"]);
    if (!Number.isFinite(failUnder) || failUnder < 0 || failUnder > 100) {
      process.stderr.write(`--fail-under must be a number between 0 and 100.\n`);
      return 1;
    }
  }

  try {
    const inspectOpts: { target: string; skill?: string } = { target };
    if (parsed.values.skill) inspectOpts.skill = parsed.values.skill;
    const report = await inspect(inspectOpts);
    const output =
      format === "json"
        ? renderJson(report)
        : format === "markdown"
          ? renderMarkdown(report)
          : renderTerminal(report);
    process.stdout.write(output);

    if (failUnder !== undefined && report.score < failUnder) {
      if (format === "terminal") {
        process.stderr.write(`Score ${report.score} is below --fail-under ${failUnder}.\n`);
      }
      return 2;
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`skill-preflight: ${message}\n`);
    return 1;
  }
}

function isFormat(value: string): value is OutputFormat {
  return value === "terminal" || value === "json" || value === "markdown";
}

function isDirectRun(): boolean {
  if (!process.argv[1]) return false;
  // npx and npm link invoke the bin through a symlink named "skill-preflight",
  // so compare real paths instead of matching the file name.
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return /(?:^|[\\/])cli\.(?:js|ts)$/.test(process.argv[1]);
  }
}

if (isDirectRun()) {
  main().then((code) => {
    process.exitCode = code;
  });
}
