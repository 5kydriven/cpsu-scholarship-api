<!-- TEMPLATE_VERSION: 2.0.0 -->
# Global guardrails
CPSU Scholarship API

## Human authority
- Respect explicit scope, architecture and release approvals.
- Reuse authorization already given in the session.
- Obtain the workflow selection before feature/fix task artifacts.
- Commit, push, PR and deployment require user authorization.

## Focus
- Make the smallest requested change; preserve API contracts.
- Ask before new tests, dependencies, lint rules or architecture.
- Keep generated bindings and migrations generated.

## Evidence and reuse
- Read memory/INDEX.md and only the relevant chunk.
- Check the service catalog before adding reusable logic.
- Use graph discovery and coverage; verify stale source directly.
- Follow CONTEXT_POLICY.md and pass bounded handoffs.

## Boundaries
- Routes/handlers adapt HTTP; services decide; repositories persist.
- Preserve text/UUID IDs, numeric storage and transaction locks.
- Cap review and QA remediation at three attempts; then escalate.
