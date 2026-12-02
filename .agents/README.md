# CPSU Scholarship API Agent OS

Refreshed in UPDATE mode on 2026-12-02T22:24:38+08:00. Feature history is preserved.

1. Start with [memory/INDEX.md](memory/INDEX.md) and [CONTEXT_POLICY.md](CONTEXT_POLICY.md).
2. Route feature/fix requests through the [orchestrator](agents/orchestrator/agent.md). Recommend `direct change`, `hotfix`, or `multiple agents`, and obtain the user selection before task artifacts. Reuse explicit authorization already given.
3. Follow the selected [direct-change](workflows/direct-change-workflow.md), [hotfix](workflows/hotfix-workflow.md), or [multiple-agent](workflows/multiple-agent-workflow.md) guide. Keep artifacts under `.agent-work/<TASK_ID>/`.
4. Initialize with the Python command below. The helper chooses HOTFIX for hotfix task IDs and FEATURE otherwise. Record DIRECT_CHANGE explicitly in STATE.json when selected.
5. Validate each handoff artifact with its matching schema. Check human approvals before transitions; the helper records state and does not enforce authorization. Orchestrators must enforce the QA retry cap.
6. Run catalog sync after service/schema changes; it uses the installed TypeScript compiler through Node. No extra parser dependency is required.

Run from the repository root in PowerShell, after scope/workflow approval:

```powershell
python .agents/scripts/manage-state.py --action=init --task=feat/<slug> --complexity=MEDIUM
python .agents/scripts/validate-artifact.py --file=.agent-work/feat/<slug>/TASK_CONTEXT.md --type=task_context
python .agents/scripts/sync-catalogs.py
bun run typecheck
bun run test
```

Replace `<slug>` before running. The artifact command requires the task context to exist. Python 3 and Node must be available; application checks use Bun and installed dependencies. `python3` is an alternate launcher.

Detected stack: TypeScript, Hono OpenAPI, Cloudflare Workers, Drizzle, PostgreSQL/Neon WebSockets, Better Auth, R2 and optional Cloudflare AI. Domains: identity, programs/eligibility, applications with TES/TDP forms, payouts, and analytics. `main` is the CI production target; `dev` exists, with no verified deployment role. Current branch: `fix/admin-closed-offering-visibility`.

Workers and workflows are compiled from [master-templates](master-templates/). The catalog sync retains its TypeScript-specific adapter; the generic sync template scans PHP and must not replace it verbatim. QA and optimizer skills load on demand. See [BOOTSTRAP_REPORT.md](BOOTSTRAP_REPORT.md) for evidence and limitations.
