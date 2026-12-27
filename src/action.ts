import { readFile, writeFile } from "node:fs/promises";
import { inspect } from "./inspect.js";
import { renderMarkdown } from "./report/markdown.js";
import { renderTerminal } from "./report/terminal.js";

async function runAction(): Promise<void> {
  const target = process.env.INPUT_TARGET || ".";
  const format = process.env.INPUT_FORMAT || "markdown";
  const failUnderRaw = process.env.INPUT_FAIL_UNDER || process.env["INPUT_FAIL-UNDER"] || "";
  const comment = (process.env.INPUT_COMMENT || "true").toLowerCase() !== "false";
  const skill = process.env.INPUT_SKILL || undefined;

  const inspectOpts: { target: string; skill?: string } = { target };
  if (skill) inspectOpts.skill = skill;
  const report = await inspect(inspectOpts);
  const markdown = renderMarkdown(report);

  process.stdout.write(format === "terminal" ? renderTerminal(report) : markdown);

  await setOutput("score", String(report.score));
  await setOutput("risk", report.risk);
  await setOutput("findings", String(report.summary.total));
  await setOutput("report", markdown);

  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    await writeFile(summaryPath, markdown, { flag: "a" });
  }

  if (comment) {
    await maybeComment(markdown);
  }

  if (failUnderRaw) {
    const failUnder = Number(failUnderRaw);
    if (Number.isFinite(failUnder) && report.score < failUnder) {
      process.stderr.write(`Score ${report.score} is below fail-under ${failUnder}.\n`);
      process.exitCode = 1;
    }
  }
}

async function setOutput(name: string, value: string): Promise<void> {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const escaped = value.replaceAll("%", "%25").replaceAll("\n", "%0A").replaceAll("\r", "%0D");
  await writeFile(outputPath, `${name}=${escaped}\n`, { flag: "a" });
}

async function maybeComment(markdown: string): Promise<void> {
  const token = process.env.GITHUB_TOKEN || process.env.INPUT_GITHUB_TOKEN;
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !eventPath || !repo) return;

  let event: { pull_request?: { number?: number }; issue?: { number?: number } };
  try {
    event = JSON.parse(await readFile(eventPath, "utf8")) as typeof event;
  } catch {
    return;
  }
  const number = event.pull_request?.number ?? event.issue?.number;
  if (!number) return;

  const body = `<!-- skill-preflight -->\n${markdown}`;
  const response = await fetch(`https://api.github.com/repos/${repo}/issues/${number}/comments`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "skill-preflight-action",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ body }),
  });
  if (!response.ok) {
    process.stderr.write(`Failed to comment on #${number}: HTTP ${response.status}\n`);
  }
}

runAction().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`skill-preflight action: ${message}\n`);
  process.exitCode = 1;
});
