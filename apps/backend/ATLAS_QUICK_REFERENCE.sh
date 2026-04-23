#!/bin/bash

# ============================================================================
# Atlas Migration Quick Reference
# ============================================================================
# This file contains common Atlas migration commands for quick reference.
# Copy and paste these commands as needed.
# ============================================================================

# Set your database URL (optional - defaults to Taskfile value)
export DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"

# ============================================================================
# DEVELOPMENT WORKFLOW (Declarative - Fast)
# ============================================================================

# 1. Edit schema files in: internal/database/schema/

# 2. Apply schema changes to database
task db:apply

# 3. Inspect current database schema
task db:inspect

# 4. See differences between schema files and database
task db:diff

# 5. Generate SQLC code after schema changes
task sqlc:generate


# ============================================================================
# PRODUCTION WORKFLOW (Versioned Migrations - Safe)
# ============================================================================

# 1. Edit schema files in: internal/database/schema/

# 2. Generate migration file from schema changes
task migrations:diff -- NAME="add_products_table"

# 3. Review the generated migration
cat internal/database/migrations/*_add_products_table.sql

# 4. Lint migration files
task migrations:lint

# 5. Apply migrations to database
task migrations:apply

# 6. Check migration status
task migrations:status


# ============================================================================
# MIGRATION MANAGEMENT
# ============================================================================

# Create empty migration file
task migrations:new -- NAME="seed_data"

# Revert last migration (DANGER - use with caution!)
task migrations:down

# Update migration directory hash
task migrations:hash

# Clean database schema (DANGER - drops everything!)
task db:clean


# ============================================================================
# USEFUL INSPECTION COMMANDS
# ============================================================================

# View database schema as SQL
atlas schema inspect -u "$DB_URL"

# View schema in HCL format
atlas schema inspect -u "$DB_URL" --format '{{ sql . }}'

# Show migration status
atlas migrate status --dir "file://internal/database/migrations" -u "$DB_URL"

# List all migration files
ls -la internal/database/migrations/


# ============================================================================
# TROUBLESHOOTING
# ============================================================================

# Test database connection
psql -h localhost -U postgres -d boilerplate -c "SELECT 1"

# Check if PostgreSQL is running
pg_isready -h localhost -p 5432

# View PostgreSQL logs (macOS with Homebrew)
tail -f /opt/homebrew/var/log/postgres.log

# Force migration version (if out of sync)
atlas migrate status --dir "file://internal/database/migrations" -u "$DB_URL"


# ============================================================================
# ENVIRONMENT-SPECIFIC EXAMPLES
# ============================================================================

# Local development
task db:apply -- DB_URL="postgres://postgres:postgres@localhost:5432/boilerplate?sslmode=disable"

# Docker environment
task db:apply -- DB_URL="postgres://postgres:postgres@db:5432/boilerplate?sslmode=disable"

# Production (example)
task migrations:apply -- DB_URL="postgres://user:password@prod-db.example.com:5432/boilerplate?sslmode=require"


# ============================================================================
# COMPLETE FEATURE ADDITION EXAMPLE
# ============================================================================

# Adding a new "products" feature:

# Step 1: Create schema file
cat > internal/database/schema/02_products.sql << 'EOF'
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
EOF

# Step 2: Apply to local database
task db:apply

# Step 3: Generate migration for version control
task migrations:diff -- NAME="add_products_table"

# Step 4: Create SQL queries
cat > internal/database/queries/products.sql << 'EOF'
-- name: CreateProduct :one
INSERT INTO products (name, price) VALUES ($1, $2) RETURNING *;

-- name: GetProductByID :one
SELECT * FROM products WHERE id = $1;
EOF

# Step 5: Generate Go code
task sqlc:generate

# Step 6: Commit changes
git add internal/database/
git commit -m "feat: add products table and queries"


# ============================================================================
# HELP
# ============================================================================

# Show all available tasks
task help

# Show Atlas help
atlas --help
atlas schema --help
atlas migrate --help

# View this file
cat ATLAS_QUICK_REFERENCE.sh
