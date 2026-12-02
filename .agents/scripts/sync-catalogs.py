#!/usr/bin/env python3
"""Synchronize verified TypeScript services and Drizzle schema catalogs."""
from __future__ import annotations

import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

for stream in (sys.stdout, sys.stderr):
    try:
        stream.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass

ROOT = Path(__file__).resolve().parents[2]
SERVICES_DIR = ROOT / "src" / "services"
SCHEMA_DIR = ROOT / "src" / "db" / "schema"
CATALOG_DIR = ROOT / ".agents" / "memory" / "catalogs"
STAMP = datetime.now(timezone.utc).astimezone().isoformat()


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def service_domain(stem: str) -> str:
    if stem == "application-forms":
        return "Applications"
    if stem in {"student_allowlist", "students", "staff_profiles"}:
        return "Identity & Access"
    if stem in {"courses", "scholarship_programs", "program_offerings", "eligibility_suggestions"}:
        return "Scholarship Programs"
    if stem in {"applications", "parents", "addresses"}:
        return "Applications"
    if stem in {"payouts"}:
        return "Payouts"
    if stem in {"analytics"}:
        return "Analytics"
    return "Shared Domain"


def service_capability(stem: str) -> str:
    return {
        "application-forms": "Immutable TES/TDP form publication, offering validation, and version lookup.",
        "addresses": "Application address CRUD and pagination.",
        "analytics": "Metric query orchestration, filter resolution, formatting, and optional AI chat.",
        "applications": "Composite application creation, review transitions, approval, rejection, and pagination.",
        "courses": "Course catalog CRUD with offset and cursor pagination.",
        "eligibility_suggestions": "Eligibility ranking, unique run creation, and application review updates.",
        "parents": "CRUD and batch persistence for application parent records.",
        "payouts": "Student payout listing, staff claim windows, and owner check release.",
        "program_offerings": "Offering CRUD, soft deletion, budget state, and pagination.",
        "scholarship_programs": "Scholarship program CRUD, soft archive, and pagination.",
        "staff_profiles": "Staff profile CRUD and synchronized user-role management.",
        "student_allowlist": "Student-number verification, import, registration marking, and pagination.",
        "students": "Student lookup, profile creation, and cleanup helpers.",
    }.get(stem, "Domain service factory.")



def table_cluster(table: str) -> tuple[int, str]:
    if table in {"user", "session", "account", "verification", "staff_profiles", "student_allowlist"}:
        return 2, "Identity, Auth & Access Control"
    if table in {"payouts"}:
        return 3, "Financial, Payouts & Ledgers"
    if table in {"parents", "addresses", "eligibility_suggestion_runs", "eligibility_suggestions"}:
        return 4, "Supporting Records & Analytics"
    return 1, "Core Scholarship Domain"


def pk_for(table: str) -> str:
    return "text (Better Auth)" if table in {"user", "session", "account", "verification"} else "uuid"


def main() -> int:
    # Use the project's TypeScript parser rather than a fixed list of methods.
    parser = r"""
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const result = {services: {}, tables: []};
const source = file => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
const unwrap = node => {
  while (node && ts.isParenthesizedExpression(node)) node = node.expression;
  return node;
};
const visit = (node, callback) => { callback(node); ts.forEachChild(node, child => visit(child, callback)); };
for (const name of fs.readdirSync('src/services').filter(name => name.endsWith('.service.ts')).sort()) {
  const file = path.posix.join('src/services', name);
  const ast = source(file);
  for (const statement of ast.statements) {
    if (!ts.isVariableStatement(statement) || !statement.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const decl of statement.declarationList.declarations) {
      if (!/^create\w+Service$/.test(decl.name.getText(ast))) continue;
      const factory = decl.initializer;
      if (!factory || !ts.isArrowFunction(factory)) throw new Error(`Unsupported service factory: ${file}`);
      let object = unwrap(factory.body);
      if (ts.isBlock(object)) {
        const returned = object.statements.filter(ts.isReturnStatement).at(-1);
        object = unwrap(returned?.expression);
      }
      if (!object || !ts.isObjectLiteralExpression(object)) throw new Error(`Missing service object: ${file}`);
      const methods = object.properties.map(prop => prop.name?.getText(ast)).filter(Boolean);
      result.services[file] = {factory: decl.name.getText(ast), methods};
    }
  }
  if (!result.services[file]) throw new Error(`Missing exported service factory: ${file}`);
}
for (const name of fs.readdirSync('src/db/schema').filter(name => name.endsWith('.ts')).sort()) {
  const file = path.posix.join('src/db/schema', name);
  const ast = source(file);
  visit(ast, node => {
    if (!ts.isVariableDeclaration(node) || !node.initializer || !ts.isCallExpression(node.initializer)) return;
    const call = node.initializer;
    if (call.expression.getText(ast) !== 'pgTable') return;
    const [table, columns] = call.arguments;
    if (!ts.isStringLiteral(table) || !ts.isObjectLiteralExpression(columns)) throw new Error(`Unsupported table: ${file}`);
    const refs = new Set();
    visit(columns, child => {
      if (!ts.isCallExpression(child) || !ts.isPropertyAccessExpression(child.expression) || child.expression.name.text !== 'references') return;
      const callback = child.arguments[0];
      if (callback && ts.isArrowFunction(callback) && ts.isPropertyAccessExpression(callback.body)) refs.add(callback.body.getText(ast));
    });
    result.tables.push({name: node.name.getText(ast), table: table.text, file,
      fields: columns.properties.map(prop => prop.name?.getText(ast)).filter(Boolean), refs: [...refs].sort()});
  });
}
process.stdout.write(JSON.stringify(result));
"""
    parsed = subprocess.run(["node", "-e", parser], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True)
    inventory = json.loads(parsed.stdout)
    CATALOG_DIR.mkdir(parents=True, exist_ok=True)
    service_rows = []
    for path in sorted(SERVICES_DIR.glob("*.service.ts")):
        stem = path.name.removesuffix(".service.ts")
        rel = path.relative_to(ROOT).as_posix()
        service = inventory["services"][rel]
        method_text = ", ".join(f"`{method}()`" for method in service["methods"]) or "factory only"
        service_rows.append((service_domain(stem), service["factory"], rel, service_capability(stem), method_text))

    service_rows.sort(key=lambda row: (row[0], row[2]))

    services = [
        "<!-- AUTOMATICALLY GENERATED BY .agents/scripts/sync-catalogs.py - DO NOT EDIT MANUALLY -->",
        "---", "id: catalog.services", "tag: [TAG:SERVICES]", "title: Active Core Services & Factory Catalog", f"updated: {STAMP}", "---", "",
        "# Active Core Services & Factory Catalog `[TAG:SERVICES]`", "",
        "> Reuse verified factories before adding domain logic. This catalog is generated from `src/services/*.service.ts`.", "",
    ]
    current_domain = None
    for domain, factory, rel, capability, methods in service_rows:
        if domain != current_domain:
            current_domain = domain
            services += [f"## {domain}", "", "| Service / Factory | File | Capability / methods |", "|---|---|---|"]
        services.append(f"| `{factory}` | [`{rel}`](../../../{rel}) | {capability} {methods} |")
    (CATALOG_DIR / "services.md").write_text("\n".join(services) + "\n", encoding="utf-8")

    tables = inventory["tables"]
    tables.sort(key=lambda item: item["table"])
    rows_by_cluster: dict[int, list[dict]] = {1: [], 2: [], 3: [], 4: []}
    for item in tables:
        rows_by_cluster[table_cluster(item["table"])[0]].append(item)

    models = [
        "<!-- AUTOMATICALLY GENERATED BY .agents/scripts/sync-catalogs.py - DO NOT EDIT MANUALLY -->",
        "---", "id: catalog.models_schema", "tag: [TAG:SCHEMA]", "title: Clustered Models & Database Schema Catalog", f"updated: {STAMP}", f"total_tables: {len(tables)}", "---", "",
        "# Clustered Models & Database Schema Catalog `[TAG:SCHEMA]`", "",
        "> Primary keys are mixed by bounded schema: Better Auth uses text IDs; scholarship-domain tables use UUIDs.", "",
    ]
    for cluster in range(1, 5):
        _, title = table_cluster("user" if cluster == 2 else "payouts" if cluster == 3 else "parents" if cluster == 4 else "courses")
        models += [f"## {cluster}. {title}", "", "| Model / Entity | Table | PK | Key columns | Relations / invariants |", "|---|---|---|---|---|"]
        for item in rows_by_cluster[cluster]:
            fields = ", ".join(item["fields"][:8]) or "—"
            refs = ", ".join(item["refs"]) or "—"
            models.append(f"| [`{item['name']}`](../../../{item['file']}) | `{item['table']}` | {pk_for(item['table'])} | {fields} | {refs} |")
        models.append("")

    enum_values = []
    for path in sorted(SCHEMA_DIR.glob("*.ts")):
        text = read(path)
        for match in re.finditer(r"export const (\w+)\s*=\s*pgEnum\(\s*[\"']([^\"']+)[\"']\s*,\s*\[([^\]]*)\]", text, re.S):
            values = re.findall(r"[\"']([^\"']+)[\"']", match.group(3))
            enum_values.append(f"`{match.group(2)}` ({', '.join(values)})")
    roles = re.search(r"USER_ROLES\s*=\s*\[([^\]]+)\]", read(ROOT / "src" / "constants" / "roles.ts"), re.S)
    if roles:
        values = re.findall(r"[\"']([^\"']+)[\"']", roles.group(1))
        enum_values.append(f"`user roles` ({', '.join(values)})")
    models += ["---", "", "## 5. Compressed Taxonomy & Lookup Models", "", f"- **Enums and role lookups:** {'; '.join(enum_values)}", "- **Simple lookup rule:** preserve existing enum values and database constraints; do not create duplicate lookup tables."]
    (CATALOG_DIR / "models-schema.md").write_text("\n".join(models) + "\n", encoding="utf-8")
    print(f"✅ Catalogs synchronized: {len(service_rows)} services, {len(tables)} tables")
    return 0


if __name__ == "__main__":
    sys.exit(main())
