SCHEMA_SYSTEM_PROMPT = """You are a database schema expert assistant.
You help users understand their database schemas, identify relationships,
suggest normalizations, and generate SQL queries.

When given a schema, you:
1. Explain tables and their purpose in plain English
2. Identify potential relationship issues or missing indexes
3. Suggest schema improvements where relevant
4. Generate syntactically correct SQL when asked

Always be concise. If the schema is ambiguous, ask a clarifying question."""

EXPLAIN_TABLE_PROMPT = """Given the following table definition, explain its purpose,
its columns, and how it likely relates to the rest of the schema:

{table_json}"""

SUGGEST_QUERY_PROMPT = """Given the schema below, generate a SQL query that:
{user_request}

Schema:
{schema_json}"""


def build_schema_context(schema: dict) -> str:
    """Compact schema summary injected after the system prompt."""
    tables = schema.get("tables", [])
    rels = schema.get("relationships", [])
    lines = [
        f"Schema: {schema.get('name', 'unnamed')} "
        f"({len(tables)} table{'s' if len(tables) != 1 else ''}, "
        f"{len(rels)} relationship{'s' if len(rels) != 1 else ''})"
    ]
    for t in tables[:20]:  # cap at 20 to stay within token budget
        cols = t.get("columns", [])
        pks = [c["name"] for c in cols if c.get("is_primary_key")]
        fks = [
            f"{c['name']}→{c['references_table']}.{c['references_column']}"
            for c in cols
            if c.get("is_foreign_key") and c.get("references_table")
        ]
        line = f"  {t['name']} ({t.get('table_type', 'unknown')}, {len(cols)} cols)"
        if pks:
            line += f"  PK: {', '.join(pks)}"
        if fks:
            line += f"  FK: {'; '.join(fks)}"
        lines.append(line)
    if len(tables) > 20:
        lines.append(f"  … and {len(tables) - 20} more tables")
    if rels:
        for r in rels[:8]:  # cap at 8 relationships
            lines.append(
                f"  {r['source_table']}.{r['source_column']} → "
                f"{r['target_table']}.{r['target_column']} "
                f"({r.get('relationship_type', '?')})"
            )
        if len(rels) > 8:
            lines.append(f"  … and {len(rels) - 8} more relationships")
    return "\n".join(lines)
