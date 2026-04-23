# Atlas Database Migration Guide

This guide explains how to use Atlas for database schema management and migrations in the go-boilerplate project.

## Table of Contents
- [Overview](#overview)
- [Two Approaches](#two-approaches)
- [Quick Start](#quick-start)
- [Development Workflow](#development-workflow)
- [Production Workflow](#production-workflow)
- [Common Commands](#common-commands)
- [Best Practices](#best-practices)
- [Troubleshooting](#troubleshooting)

---

## Overview

**Atlas** is a modern database schema management tool that provides:
- **Declarative Schema Management**: Define your desired state in SQL files
- **Automatic Migration Generation**: Atlas computes the diff and generates migrations
- **Safe Migrations**: Linting and validation before applying changes
- **Multi-Environment Support**: Different configurations for local, dev, and production

---

## Two Approaches

The boilerplate supports two approaches for schema management:

### 1. **Declarative (Recommended for Development)**
You define the desired schema in `internal/database/schema/` files, and Atlas synchronizes the database to match.

**Best for:**
- Local development
- Rapid prototyping
- Simple schema changes

### 2. **Versioned Migrations (Recommended for Production)**
Atlas generates migration files in `internal/database/migrations/` that are applied sequentially.

**Best for:**
- Production deployments
- Team collaboration
- Audit trails and rollbacks

---

## Quick Start

### Prerequisites

1. **Install Atlas:**
```bash
# macOS
brew install ariga/tap/atlas

# Linux
curl -sSf https://atlasgo.sh | sh

# Or download from: https://atlasgo.io/docs/getting-started/
```

2. **Verify installation:**
```bash
atlas version
```

3. **Set your database URL:**
```bash
# Option 1: Use default (defined in Taskfile)
# postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable

# Option 2: Override with your credentials
export DB_URL="postgres://youruser:yourpass@localhost:5432/boilerplate?sslmode=disable"
```

---

## Development Workflow

### Approach 1: Declarative Schema Sync (Fastest)

This is the **easiest and fastest** way to work with the database during development.

#### Step 1: Edit Schema Files

Create or edit schema files in `internal/database/schema/`:

```sql
-- File: internal/database/schema/02_products.sql
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### Step 2: Apply Schema to Database

```bash
cd apps/backend

# Apply all schema changes
task db:apply

# Or with custom database URL
task db:apply -- DB_URL="postgres://user:pass@localhost:5432/db"
```

**What happens:**
- Atlas compares your schema files with the actual database
- Generates and executes the necessary SQL to sync them
- Creates tables, indexes, constraints, etc.

#### Step 3: Inspect the Database

```bash
# View current database schema
task db:inspect

# View as SQL
task db:inspect -- DB_URL="postgres://..." | atlas schema inspect --env local
```

#### Step 4: Generate SQLC Code

After schema changes, regenerate your type-safe Go code:

```bash
task sqlc:generate
```

**That's it!** Your database is now updated and you can start writing queries.

---

### Approach 2: Versioned Migrations (For Production)

When you're ready to commit changes or deploy to production, generate migration files.

#### Step 1: Edit Schema Files

Same as above, edit your schema files in `internal/database/schema/`.

#### Step 2: Generate Migration File

```bash
# Generate a migration file from schema changes
task migrations:diff -- NAME="add_products_table"
```

**What happens:**
- Atlas compares schema files with the last migration state
- Creates a new migration file: `internal/database/migrations/YYYYMMDDHHMMSS_add_products_table.sql`
- The file contains both `up` and `down` SQL

#### Step 3: Review Migration

Always review the generated migration:

```bash
# View the generated file
cat internal/database/migrations/*_add_products_table.sql
```

**Example generated migration:**
```sql
-- Create "products" table
CREATE TABLE "public"."products" (
    "id" uuid NOT NULL DEFAULT gen_random_uuid(),
    "name" character varying(255) NOT NULL,
    "price" numeric(10, 2) NOT NULL,
    "created_at" timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY ("id")
);
```

#### Step 4: Apply Migrations

```bash
# Apply all pending migrations
task migrations:apply

# Check migration status
task migrations:status
```

#### Step 5: Generate SQLC Code

```bash
task sqlc:generate
```

---

## Production Workflow

For production deployments, always use **versioned migrations**:

### Deployment Steps

1. **Generate migrations locally:**
```bash
task migrations:diff -- NAME="release_v1.2.0"
```

2. **Lint migrations:**
```bash
task migrations:lint
```

3. **Commit migration files to Git:**
```bash
git add internal/database/migrations/
git commit -m "feat: add products table migration"
```

4. **Deploy to production:**
```bash
# On production server or CI/CD
task migrations:apply -- DB_URL="postgres://prod-db-url/dbname"
```

5. **Verify:**
```bash
task migrations:status -- DB_URL="postgres://prod-db-url/dbname"
```

---

## Common Commands

### Schema Management (Declarative)

```bash
# Apply schema changes to database
task db:apply

# Inspect current database schema
task db:inspect

# Show differences between schema and database
task db:diff

# Drop all schema resources (DANGER!)
task db:clean
```

### Migration Management (Versioned)

```bash
# Generate migration from schema changes
task migrations:diff -- NAME="add_users_table"

# Create empty migration file
task migrations:new -- NAME="seed_data"

# Apply pending migrations
task migrations:apply

# Check migration status
task migrations:status

# Revert last migration (DANGER!)
task migrations:down

# Lint migration files
task migrations:lint

# Update migration directory hash
task migrations:hash
```

### Custom Database URL

All commands accept a custom `DB_URL` parameter:

```bash
task db:apply -- DB_URL="postgres://user:password@host:5432/dbname?sslmode=require"
task migrations:apply -- DB_URL="postgres://..."
```

---

## Best Practices

### 1. **Use Declarative for Development**
During local development, use `task db:apply` for fast iterations.

### 2. **Generate Migrations Before Committing**
Always generate migration files before committing schema changes:
```bash
task migrations:diff -- NAME="feature_name"
```

### 3. **Review Generated Migrations**
Never blindly trust auto-generated migrations. Always review them:
```bash
cat internal/database/migrations/*_your_migration.sql
```

### 4. **Test Migrations Locally**
Before deploying to production, test migrations on a local copy of production data.

### 5. **Use Meaningful Names**
Use descriptive names for migrations:
```bash
# Good
task migrations:diff -- NAME="add_products_table"
task migrations:diff -- NAME="add_user_roles_column"

# Bad
task migrations:diff -- NAME="migration1"
task migrations:diff -- NAME="changes"
```

### 6. **Never Edit Applied Migrations**
Once a migration is applied, never edit it. Create a new migration for changes.

### 7. **Keep Schema Files Organized**
Use numbered prefixes for schema files:
```
internal/database/schema/
├── 00_extensions.sql
├── 01_store_owner.sql
├── 02_products.sql
└── 03_orders.sql
```

### 8. **Use Transactions**
Wrap migrations in transactions when possible (Atlas does this by default for PostgreSQL).

### 9. **Backup Before Production Deployments**
Always backup your production database before applying migrations.

### 10. **Monitor Migration Performance**
For large tables, consider:
- Adding indexes concurrently
- Using batch operations
- Testing on staging first

---

## Working with SQLC

After any schema change, regenerate your SQLC code:

```bash
# 1. Apply schema changes
task db:apply

# 2. Write SQL queries in internal/database/queries/*.sql

# 3. Generate Go code
task sqlc:generate

# 4. The generated code is in internal/database/dbgen/
```

**Example query file:**
```sql
-- File: internal/database/queries/products.sql

-- name: CreateProduct :one
INSERT INTO products (name, price)
VALUES ($1, $2)
RETURNING *;

-- name: GetProductByID :one
SELECT * FROM products WHERE id = $1;
```

---

## Troubleshooting

### Atlas is not installed

```bash
# Install Atlas
curl -sSf https://atlasgo.sh | sh

# Verify installation
atlas version
```

### Database connection failed

```bash
# Test connection
psql -h localhost -U postgres -d boilerplate

# Check if PostgreSQL is running
pg_isready -h localhost -p 5432

# Verify environment variables
echo $DB_URL
```

### "Migration already applied" error

```bash
# Check migration status
task migrations:status

# If migrations are out of sync, force the version
atlas migrate status --dir "file://internal/database/migrations" -u "$DB_URL"
```

### Schema drift detected

If your database schema doesn't match your schema files:

```bash
# See the differences
task db:diff

# Sync the database
task db:apply
```

### Can't generate migration

```bash
# Ensure migration directory hash is valid
task migrations:hash

# Then try again
task migrations:diff -- NAME="your_migration"
```

### Dev database issues

Atlas uses Docker for the dev database by default. Ensure Docker is running:

```bash
# Check Docker
docker ps

# If Docker is not available, use a real database
atlas migrate diff NAME \
  --dir "file://internal/database/migrations" \
  --to "file://internal/database/schema" \
  --dev-url "postgres://postgres:password@localhost:5432/dev"
```

### Reverting a bad migration

```bash
# Revert last migration
task migrations:down

# Or manually fix with SQL
psql -h localhost -U postgres -d boilerplate
# Then run your fix SQL commands
```

---

## Migration Directory Structure

```
internal/database/
├── schema/                    # Desired state (declarative)
│   ├── 00_extensions.sql
│   ├── 01_store_owner.sql
│   └── 02_products.sql
├── migrations/                # Versioned migrations
│   ├── 20240101000000_setup.sql
│   ├── 20240102000000_add_products.sql
│   └── atlas.sum             # Hash file (auto-generated)
└── queries/                   # SQLC queries
    └── products.sql
```

---

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Database Migrations

on:
  push:
    branches: [main]

jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Install Atlas
        run: curl -sSf https://atlasgo.sh | sh
      
      - name: Apply migrations
        run: |
          cd apps/backend
          atlas migrate apply \
            --dir "file://internal/database/migrations" \
            -u "${{ secrets.DATABASE_URL }}"
```

---

## Additional Resources

- [Atlas Documentation](https://atlasgo.io/docs)
- [Atlas CLI Reference](https://atlasgo.io/cli-reference)
- [Schema Documentation](https://atlasgo.io/atlas-schema/sql)
- [Migration Directory](https://atlasgo.io/concepts/migration-directory)

---

## Quick Reference Card

```bash
# ===== DEVELOPMENT (Fast) =====
# Edit schema files, then:
task db:apply              # Sync database
task sqlc:generate         # Generate Go code

# ===== PRODUCTION (Safe) =====
# Edit schema files, then:
task migrations:diff -- NAME="feature"  # Generate migration
task migrations:lint                    # Validate
task migrations:apply                   # Deploy

# ===== USEFUL COMMANDS =====
task db:inspect            # View current schema
task db:diff               # See differences
task migrations:status     # Check migration status
task migrations:down       # Revert last (DANGER!)
```

---

Happy migrating! 🚀
