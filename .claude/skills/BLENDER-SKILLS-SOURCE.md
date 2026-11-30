# blender-skills (vendored)

- Source: https://github.com/arjun988/blender-skills (MIT, see BLENDER-SKILLS-LICENSE)
- Version: 1.3.0, commit `904f095d8f36a6e72adaebb08d07f884a074743d`
- Installed: 94 skill folders + shared `references/`, copied from the pack's `.claude/skills/`.
- Local modification (1): `blender-director/SKILL.md` had a duplicated `role:` key in its YAML frontmatter
  (`specialist` and `orchestrator`). Strict YAML parsers reject duplicate keys, which can stop the skill
  from loading, so the `role: specialist` line was removed. All 94 pack SKILL.md files (plus the
  `blender-headless` adapter) now parse with a strict, duplicate-key-rejecting YAML loader.
- Not installed: the pack's `.mcp.json` / `.cursor/mcp.json`. They start a Windows-only (`cmd /c uvx blender-mcp`) MCP bridge that needs a running Blender GUI.
  In this repo, Blender runs headless instead. See the `blender-headless` skill and `starter-kit/blender/README.md`.

To update: re-copy `.claude/skills/` from a newer checkout, keep `blender-headless/`, and refresh this file.
