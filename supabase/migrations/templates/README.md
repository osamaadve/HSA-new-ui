# Industry Template Scripts

This folder contains SQL scripts for creating industry-specific templates.

## Prerequisites

Before creating any industry template, you must first run the base template creation script:

```bash
# Run this FIRST to create the base 'template' schema
psql -f ../clone_tenant_taiz_as_template.sql
```

## Available Templates

| Template    | Script                            | Industry    | Description                         |
| ----------- | --------------------------------- | ----------- | ----------------------------------- |
| Healthcare  | `create_healthcare_template.sql`  | healthcare  | Hospitals, clinics, medical centers |
| Hospitality | `create_hospitality_template.sql` | hospitality | Hotels, resorts, accommodation      |

## Usage

### Creating a Template

```bash
# Run from the supabase directory or use your preferred method
psql -f migrations/templates/create_healthcare_template.sql
```

Or run via Supabase CLI:

```bash
supabase db execute --file migrations/templates/create_healthcare_template.sql
```

### Creating a New Industry Template

1. Copy `_template_creator_blank.sql` to a new file (e.g., `create_education_template.sql`)
2. Update the configuration variables at the top:
   - `v_template_slug` - URL-safe identifier (e.g., 'education')
   - `v_template_name` - Display name (e.g., 'Education Support Template')
   - `v_industry` - Industry type (e.g., 'education')
   - `v_description` - Full description
   - `v_icon` - Icon name (see options below)
3. Modify the TEAMS section with your industry-specific teams
4. Modify the PRIORITIES section with appropriate SLAs
5. Modify the CATEGORIES section with relevant ticket categories
6. Run the script

### Available Icons

- `building-2` - General/Corporate
- `heart-pulse` - Healthcare
- `bed` - Hospitality
- `code-2` - Technology
- `graduation-cap` - Education
- `shopping-cart` - Retail
- `landmark` - Finance/Government
- `factory` - Manufacturing
- `home` - Real Estate

### Available Industries

- `general` - General purpose
- `healthcare` - Healthcare/Medical
- `hospitality` - Hotels/Resorts
- `technology` - IT/Software
- `education` - Schools/Universities
- `retail` - Stores/E-commerce
- `finance` - Banks/Insurance
- `manufacturing` - Factories/Production
- `realestate` - Property Management

## Template Structure

Each template creates:

1. **Schema**: `template_[slug]` (e.g., `template_healthcare`)
2. **Teams**: Industry-specific support teams
3. **Priorities**: SLA-based priority levels
4. **Categories**: Hierarchical ticket categories with:
   - Default team assignment
   - Default priority
   - Parent/child relationships

## What Gets Cloned

When creating a new industry template, the script:

1. Clones the base `template` schema (all tables, functions, triggers, RLS policies)
2. Clears the seed data tables (teams, priorities, categories)
3. Inserts industry-specific seed data
4. Registers the template in `public.tenant_templates`

## Template Metadata

Each template includes metadata:

```json
{
  "created_at": "2026-01-29T00:00:00Z",
  "version": "1.0.0",
  "seed_data": {
    "teams": 8,
    "priorities": 7,
    "categories": 40
  },
  "features": ["emergency_support", "hipaa_ready"],
  "recommended_for": ["hospitals", "clinics"]
}
```

## Verifying Templates

After running a template script, verify with:

```sql
-- Check template registration
SELECT name, slug, schema_name, industry, is_active
FROM public.tenant_templates;

-- Check seed data counts
SELECT
  'Teams' as type, COUNT(*) as count
FROM template_healthcare.teams
UNION ALL
SELECT 'Priorities', COUNT(*) FROM template_healthcare.ticket_priorities
UNION ALL
SELECT 'Categories', COUNT(*) FROM template_healthcare.ticket_categories;
```

## Updating an Existing Template

1. Make changes to the seed data in the script
2. Re-run the script (it will drop and recreate the schema)

⚠️ **Warning**: Re-running a template script will replace all seed data. This does not affect existing tenants that were created from the template.
