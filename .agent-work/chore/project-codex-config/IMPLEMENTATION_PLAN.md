# Implementation Plan

1. Add a minimal `.codex/config.toml` registering the official OpenAI docs MCP for this project.
2. Move the template version comments below YAML frontmatter in the two affected skills and their source templates.
3. Parse the TOML and validate frontmatter for every project skill, then run `git diff --check`.
4. Record verification in `QA_REPORT.md`.

No runtime, migration, or dependency changes are involved.
