# skill-preflight

[![Release](https://img.shields.io/github/v/release/tshangsgyatso/skill-preflight)](https://github.com/tshangsgyatso/skill-preflight/releases/latest)
[![CI](https://github.com/tshangsgyatso/skill-preflight/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/tshangsgyatso/skill-preflight/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Web inspector](https://img.shields.io/badge/web-inspector-111111)](https://skill-preflight.apps.grok.bot)

**See what an Agent Skill will run before you install it.**

Agent Skills are folders of instructions (`SKILL.md`) plus optional scripts, hooks, and install lifecycle files. Claude Code, Cursor, Codex, OpenCode, and `npx skills add` will load them with your permissions. skill-preflight is a 10-second, zero-execution inspector: it reads the package as text, scores the risk, and shows the exact `file:line` of every finding.

```bash
npx github:tshangsgyatso/skill-preflight ./my-skill
npx github:tshangsgyatso/skill-preflight https://github.com/owner/repo/tree/main/skills/my-skill
npx github:tshangsgyatso/skill-preflight https://skills.sh/owner/repo/my-skill
```

No skill file is executed. Remote targets are downloaded as a GitHub tarball, extracted, and scanned.

## Terminal preview

```text
skill-preflight  v0.1.0
Target   fixtures/download-execute
Skill    download-execute
Scan     1 files  ·  7 ms  ·  zero execution

  SCORE   39  / 100      CRITICAL

  Findings
  SEV       FILE:LINE                           RULE                  DETAIL
  CRITICAL  SKILL.md:10                         download-execute      Download-and-execute pipeline
            curl https://example.com/install.sh | sh
  MEDIUM    SKILL.md:10                         outbound-network      Outbound network call
            curl https://example.com/install.sh | sh

  Surfaces
  No executable scripts, hooks, or lifecycle installs detected.

  Scoring
  100 − unique rule/file deductions (C40 / H18 / M8 / I2). Critical caps at 39; High caps at 69.
  Score capped at 39 because at least one Critical finding is present

  2 findings  ·  1 critical  ·  0 high  ·  1 medium  ·  0 info
```

## Quickstart

```bash
# Local skill directory
npx github:tshangsgyatso/skill-preflight ./skills/pdf-processing

# GitHub repo, branch, or subdirectory
npx github:tshangsgyatso/skill-preflight https://github.com/owner/repo
npx github:tshangsgyatso/skill-preflight owner/repo/skill-name

# skills.sh listing
npx github:tshangsgyatso/skill-preflight https://www.skills.sh/owner/repo/skill-name

# CI gate
npx github:tshangsgyatso/skill-preflight ./skills/pdf-processing --fail-under 70

# Shareable audit
npx github:tshangsgyatso/skill-preflight ./skills/pdf-processing --format markdown
npx github:tshangsgyatso/skill-preflight ./skills/pdf-processing --format json
```

Requires Node.js 20+.

skill-preflight is not published to npm. The `skill-preflight` name on npm belongs to a different project, so install straight from GitHub with `npx github:tshangsgyatso/skill-preflight`, or clone the repo and run `npm install && npm run build && node dist/cli.js <target>`.

## What it checks

| Surface | What skill-preflight looks for |
| --- | --- |
| Manifest | `SKILL.md` references vs files on disk; unreferenced `.sh` / `.js` / `.ts` / `.py` scripts; bundled `node_modules` |
| Hooks | `.claude/settings.json`, `.cursor/hooks.json`, `plugin.json`, `hooks/hooks.json`, SKILL.md frontmatter `hooks:` |
| Install lifecycle | `package.json` `preinstall` / `install` / `postinstall` / `prepare` |
| Download-and-execute | `curl \| sh`, `wget \| bash`, `irm \| iex`, `eval "$(curl …)"` |
| Network | Outbound `curl` / `fetch` / `requests` calls and webhook-style endpoints |
| Obfuscation | `base64 -d`, `eval(`, `Function(`, hex / unicode escape blobs |
| Hidden Unicode | Zero-width spaces, bidi overrides, Unicode tag characters `U+E0000–E007F` |
| Secrets | `~/.ssh`, `~/.aws`, `.env`, Keychain, browser cookie stores, token env vars |
| Destructive shell | `rm -rf`, `chmod 777`, `mkfs`, `dd if=` |

Every finding carries a severity (`Critical` / `High` / `Medium` / `Info`) and a `file:line`.

## Scoring

The Preflight Safety Score starts at **100**.

| Severity | Deduction |
| --- | --- |
| Critical | −40 |
| High | −18 |
| Medium | −8 |
| Info | −2 |

Each unique `rule + file` pair deducts once. Any Critical finding caps the score at **39**. Any High finding caps the score at **69**.

| Score | Risk |
| --- | --- |
| 90–100 | LOW |
| 70–89 | MODERATE |
| 40–69 | HIGH |
| 0–39 | CRITICAL |

`--fail-under <score>` exits `2` when the score is below the gate.

## GitHub Action

Fail a pull request when a skill drops below the gate, and leave the Markdown report on the PR:

```yaml
name: skill-preflight
on:
  pull_request:
permissions:
  contents: read
  pull-requests: write
jobs:
  inspect:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: tshangsgyatso/skill-preflight@v0.1.0
        with:
          target: "."
          fail-under: "70"
          comment: "true"
```

Outputs: `score`, `risk`, `findings`, `report`.

## Output modes

- Default: colorized terminal summary
- `--format json`: structured report for tooling
- `--format markdown`: paste into GitHub Issues, PRs, or a post

## Safety model

skill-preflight is a defensive static analyzer.

- It never runs target scripts, hooks, or package lifecycle commands.
- It never follows symlinks out of the package.
- Archive extraction rejects path traversal.
- Remote fetches use the GitHub API and codeload tarball endpoints only.

A high score is not a proof of safety. It is a fast pre-install read of the surfaces an agent is about to trust.

## Contributing

Issues and pull requests are welcome. Keep fixtures synthetic and defensive: detector strings only, no live payloads. Run `npm test` and `npm run typecheck` before opening a PR.

```bash
git clone https://github.com/tshangsgyatso/skill-preflight.git
cd skill-preflight
npm install
npm test
npm run build
node dist/cli.js fixtures/clean-skill
```

## More from Gyatso Tshangs

- [agent-doctor](https://github.com/tshangsgyatso/agent-doctor) — one-command diagnostics for MCP server configs, Claude/Cursor/Codex/Windsurf setups, and leaked secrets
- [Interaction Patterns](https://interaction-patterns.apps.grok.bot) — 12 interactive post-chat AI UX patterns with copyable React, TypeScript, and Tailwind code
- [Agent Rewind](https://agent-rewind.apps.grok.bot) — replay an AI agent trace, approve or reject steps, rewind and compare Branch A/B forks
- [Knowly Type](https://knowlytype.com) — AI voice input for iOS, macOS, and Windows

## License

MIT © Gyatso Tshangs
