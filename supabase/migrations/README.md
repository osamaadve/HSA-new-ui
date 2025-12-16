# HSA Database Migrations

## Structure

```
migrations/
├── README.md           # This file
├── _legacy/            # Archived migrations (72 files) - for historical reference only
└── (new migrations)    # Place new migrations here
```

## AI Schema Reference

For AI assistants and development reference, use:

- **Quick Reference**: `../AI_SCHEMA_REFERENCE.sql` (next to this folder)
- **Full Documentation**: `../../Doc/Database Architecture/DB/SUPABASE_PRODUCTION_SCHEMA.sql`

## Source of Truth

The production-verified schema is based on `tenant_nojomarwa` - a live tenant with all the latest updates.

## Tables (17 per tenant)

| Table                   | Purpose                       |
| ----------------------- | ----------------------------- |
| `users`                 | User management with roles    |
| `teams`                 | Support team organization     |
| `ticket_priorities`     | Priority levels with SLA      |
| `ticket_categories`     | Hierarchical categories       |
| `tickets`               | Core ticketing                |
| `ticket_messages`       | Ticket conversations          |
| `attachments`           | File attachments              |
| `notifications`         | In-app notifications          |
| `chat_sessions`         | AI chat sessions              |
| `chat_messages`         | Chat messages with embeddings |
| `chat_attachments`      | Chat file attachments         |
| `chat_handoff_requests` | Agent handoff                 |
| `knowledge_articles`    | KB articles                   |
| `knowledge_embeddings`  | RAG vector chunks             |
| `suggested_questions`   | Widget questions              |
| `messaging_channels`    | Multi-channel config          |
| `widget_config`         | Chat widget settings          |

## Legacy Migrations

The `_legacy/` folder contains all historical migrations that have already been applied to production. These are kept for:

- Historical reference
- Debugging issues
- Understanding evolution of the schema

**Do NOT run legacy migrations** - they are for reference only.

## Creating New Migrations

When adding new features, create new migration files with the format:

```
YYYYMMDDHHMMSS_description.sql
```

Example: `20241216140000_add_new_feature.sql`
