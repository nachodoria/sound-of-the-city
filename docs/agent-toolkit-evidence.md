# Agent Toolkit evidence: the `aws-amplify` skill

This file records how the **aws-amplify** skill was installed through the
**Agent Toolkit for AWS** and how it was used to build Sound of the City.
Screenshots referenced below live in `docs/evidence/`.

## 1. Installation (2026-12-09)

Installed during `aws configure sso` (AWS CLI 2.43.5, macOS), which offered to
configure AWS skills and the AWS MCP server for the coding agents on the machine:

```
Configure AWS skills and the AWS MCP server for your AI coding agent(s)? [y/n/never]: y
Detecting installed AI coding agents...
  ✓ Claude Code — ~/.claude/skills
Fetching default AWS skills...
Install 28 default AWS skills? [Y/n]: y
  [3/28] aws-amplify
  ...
Skills installed to:
  Claude Code — ~/.claude/skills
Configure AWS MCP server connection? [Y/n]: Y
Keep AWS skills up to date automatically? [Y/n]: Y
```

Screenshot: `docs/evidence/01-agent-toolkit-install.png`

### Verification

```
$ aws agent-toolkit list-installed-skills
  { "agent": "Claude Code", "name": "aws-amplify",
    "path": "~/.claude/skills/aws-amplify/SKILL.md" }

$ aws agent-toolkit get-skill-metadata --skill-name aws-amplify
  { "name": "aws-amplify", "skillVersion": "v3", "categories": ["aws-core"], ... }
```

The toolkit also installed a Claude Code `SessionStart` hook
(`aws agent-toolkit update-skill --hook --agent claude-code`) that keeps the
skill up to date.

## 2. Usage log

Each entry: date, what we built, and which part of the skill guided it.

| Date | Step | Skill guidance used |
|---|---|---|
| 2026-12-09 | Picked the deploy region: the new Amplify is not offered in ca-central-1, so the app goes to us-east-1 | `references/getting-started.md` (credentials and region, `app list`) |
| 2026-12-09 | Picked Amplify Gen 3 (`aws amplifygen3`) over Gen 2 | `SKILL.md` "Gen 3 or Gen 2: Decide First" |
| 2026-12-09 | Scaffolded Next.js and ran `aws amplifygen3 local init`, which wrote `amplify.jsonc` with the Next.js adapter build | `references/getting-started.md`, `references/backend-local-setup.md` |
| 2026-12-09 | Put the hourly world data job (Lambda + EventBridge Scheduler + S3) in its own CDK stack in `infra/`, because Gen 3 has no cron, functions or storage. The skill points scheduled jobs outside the backend. Deployed `SoundOfTheCityWorldData` to us-east-1 (commit 96bcb71) | `references/backend-available.md` ("Not available": cron or scheduled jobs, file storage) |

Add a row whenever the skill shapes a decision or a command (backend, auth,
migrations, deploys, integrations), and reference the commit or PR.
