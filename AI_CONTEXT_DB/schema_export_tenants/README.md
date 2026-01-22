# Schema Export Scripts

Scripts to export the `tenant_nojomarwa` schema for AI context and documentation.

## Folder Structure

```
schema_export/
├── 01_tables_columns/
│   ├── 01_tables_columns.sql
│   └── 01_tables_columns.md      ← Paste output here
├── 02_primary_keys/
│   ├── 02_primary_keys.sql
│   └── 02_primary_keys.md
├── 03_foreign_keys/
│   ├── 03_foreign_keys.sql
│   └── 03_foreign_keys.md
├── 04_unique_constraints/
│   ├── 04_unique_constraints.sql
│   └── 04_unique_constraints.md
├── 05_check_constraints/
│   ├── 05_check_constraints.sql
│   └── 05_check_constraints.md
├── 06_indexes/
│   ├── 06_indexes.sql
│   └── 06_indexes.md
├── 07_functions/
│   ├── 07_functions.sql
│   └── 07_functions.md
├── 08_triggers/
│   ├── 08_triggers.sql
│   └── 08_triggers.md
├── 09_views/
│   ├── 09_views.sql
│   └── 09_views.md
├── 10_sequences/
│   ├── 10_sequences.sql
│   └── 10_sequences.md
├── 11_rls_policies/
│   ├── 11_rls_policies.sql
│   └── 11_rls_policies.md
├── 12_enum_types/
│   ├── 12_enum_types.sql
│   └── 12_enum_types.md
├── 13_table_permissions/
│   ├── 13_table_permissions.sql
│   └── 13_table_permissions.md
├── 14_table_dependencies/
│   ├── 14_table_dependencies.sql
│   └── 14_table_dependencies.md
└── 15_schema_summary/
    ├── 15_schema_summary.sql
    └── 15_schema_summary.md
```

## Scripts Overview

| #   | Folder                  | Description                                              |
| --- | ----------------------- | -------------------------------------------------------- |
| 01  | `01_tables_columns`     | All tables with column details (type, nullable, default) |
| 02  | `02_primary_keys`       | Primary key constraints                                  |
| 03  | `03_foreign_keys`       | Foreign key relationships with update/delete rules       |
| 04  | `04_unique_constraints` | Unique constraints                                       |
| 05  | `05_check_constraints`  | Check constraints                                        |
| 06  | `06_indexes`            | All indexes with definitions                             |
| 07  | `07_functions`          | Functions with full SQL definitions                      |
| 08  | `08_triggers`           | Triggers with timing and event info                      |
| 09  | `09_views`              | Views with definitions                                   |
| 10  | `10_sequences`          | Sequences configuration                                  |
| 11  | `11_rls_policies`       | Row Level Security policies                              |
| 12  | `12_enum_types`         | Custom enum types and values                             |
| 13  | `13_table_permissions`  | Grants and privileges                                    |
| 14  | `14_table_dependencies` | Table dependency graph                                   |
| 15  | `15_schema_summary`     | Object count statistics                                  |

## Usage

1. Go to **Supabase Dashboard → SQL Editor**
2. Open a `.sql` script and run it
3. Export results as JSON and paste into the corresponding `.md` file

## Changing Schema

To export a different tenant schema, replace `tenant_nojomarwa` with the target schema name in each SQL script.
