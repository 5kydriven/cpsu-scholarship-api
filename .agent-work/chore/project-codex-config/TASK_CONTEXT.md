# Task Context: Project Codex Configuration

## Goal
Add repository-scoped Codex config for this project's MCP usage and clear the two invalid skill-manifest warnings.

## Scope
- Add `.codex/config.toml` with the official OpenAI developer documentation MCP endpoint.
- Keep project skills under `.agents/skills/`; make the two invalid frontmatter blocks parseable and align their templates.
- Leave machine-specific/global MCP registrations and credentials in user config.

## Acceptance Criteria
- `.codex/config.toml` is valid TOML and contains the project-scoped docs MCP.
- All three project skill manifests begin with valid YAML frontmatter containing `name` and `description`.
- The two corrected templates preserve the same valid frontmatter structure.
- `git diff --check` passes.

## Non-goals
- Do not add dependencies, alter application code, or modify user-level Codex config.
