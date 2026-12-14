# OpenCode repository guidance

- Read `../AGENTS.md` for canonical repo commands, ownership boundaries, generated-data rules, and the installed Next.js documentation requirement; keep those rules there rather than duplicating them here.
- Read `context/agent-context.md` for implementation status when relevant; verify behavior against executable source when context notes are historical.
- Auto-invoke relevant skills: before investigating or editing, match the request against available skill descriptions and load each applicable skill with the `skill` tool (for example, `diagnosing-bugs` for reported failures, UI skills for interface work, and `world-data` or `planet-data` for those areas). Do not load unrelated skills.
