<!-- TEMPLATE_VERSION: 2.0.0 -->
# Conventions [TAG:CONVENTIONS]
Updated: 2026-12-02T22:24:38+08:00

- Hono OpenAPI routes define contracts/guards; handlers adapt HTTP; services own business rules; repositories own Drizzle persistence.
- Better Auth IDs are text; scholarship tables use UUID defaultRandom(). PostgreSQL numeric columns store fixed-scale decimal strings. Approval currently converts amounts to integer cents; avoid silently changing precision behavior.
- Repository transactions and row locks protect application insertion, approval budgets, form publication, and payouts. Composite application creation additionally uses compensating deletion; it is not one atomic transaction.
- Better Auth hydrates db/auth/user/session context. Explicit requireAuth/requireRole guards enforce student < personnel < admin; resource ownership needs separate checks. No tenant scoping is implemented in the inspected schemas/middleware.
- Preserve Set-Cookie propagation, error envelopes, pagination shapes, and R2 PUBLIC_URL responses.
- Local pg clients and remote Neon WebSocket pools are per connection; middleware disposes both in finally. Do not assume a cached Neon HTTP client.
- Reuse the @/ alias, existing schema/OpenAPI helpers, and service factories. Keep generated migrations and Worker bindings generated.
- Ask before new tests, dependencies, lint rules, or architecture changes. Existing checks: bun run typecheck; bun run test (tsx --test, node:test).
