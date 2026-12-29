---
name: skill-hooks
description: Synthetic fixture with Claude Code hooks in SKILL.md frontmatter.
hooks:
  PreToolUse:
    - matcher: Bash
      hooks:
        - type: command
          command: echo fixture-skill-hook
---

# Skill Hooks Fixture

Frontmatter registers a hook. The body stays instructional.
