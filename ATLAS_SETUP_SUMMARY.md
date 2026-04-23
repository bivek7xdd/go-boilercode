# Atlas Migration Setup - Summary

## What Was Changed

I've fully configured **Atlas** as the database migration tool for your go-boilerplate project. Here's what was set up:

---

## New Files Created

### 1. **atlas.hcl** 
**Location:** `apps/backend/atlas.hcl`

Atlas configuration file that defines:
- Database connection variables
- Environment configurations (local, dev, prod)
- Migration directory settings
- Dev database for safe migration planning

### 2. **ATLAS_MIGRATION_GUIDE.md**
**Location:** `apps/backend/ATLAS_MIGRATION_GUIDE.md`

Comprehensive 543-line guide covering:
- Overview of Atlas and its benefits
- Two migration approaches (Declarative vs Versioned)
- Quick start instructions
- Development workflow
- Production workflow
- Common commands reference
- Best practices
- Troubleshooting guide
- CI/CD integration examples

### 3. **ATLAS_QUICK_REFERENCE.sh**
**Location:** `apps/backend/ATLAS_QUICK_REFERENCE.sh`

Executable script with copy-paste commands for:
- Development workflow (declarative)
- Production workflow (versioned migrations)
- Migration management
- Database inspection
- Troubleshooting
- Complete feature addition example

---

## Updated Files

### 1. **Taskfile.yml**
**Location:** `apps/backend/Taskfile.yml`

**New Commands Added:**

#### Schema Management (Declarative - for development)
```bash
task db:apply          # Apply schema changes to database
task db:inspect        # Inspect current database schema
task db:diff           # Show differences between schema and database
task db:clean          # Drop all schema resources (with confirmation)
```

#### Migration Management (Versioned - for production)
```bash
task migrations:diff   # Generate migration file from schema changes
task migrations:apply  # Apply pending migrations
task migrations:status # Check migration status
task migrations:new    # Create empty migration file
task migrations:lint   # Lint migration files
task migrations:hash   # Update migration directory hash
task migrations:down   # Revert last migration (with confirmation)
```

**Removed Old Commands:**
- `task migrations:up` (replaced by `task migrations:apply`)
- `task migrations:down` (replaced by Atlas version)
- `task migrations:new` (replaced by Atlas version)
- `task schema:apply` (replaced by `task db:apply`)

### 2. **README.md**
**Location:** `/README.md`

Updated quick start section to include:
- Atlas migration commands
- Links to detailed migration guide
- Two approaches (declarative vs versioned)
- Updated available commands list

### 3. **WORKFLOW.md**
**Location:** `/WORKFLOW.md`

Updated to include:
- Atlas migration commands in step-by-step guide
- Troubleshooting section for Atlas
- Updated command checklist

---

## How to Use Atlas

### For Local Development (Fastest)

```bash
cd apps/backend

# 1. Edit schema files
# internal/database/schema/02_products.sql

# 2. Apply to database
task db:apply -- DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"

# 3. Generate SQLC code
task sqlc:generate
```

### For Production (Safe)

```bash
cd apps/backend

# 1. Edit schema files
# internal/database/schema/02_products.sql

# 2. Generate migration file
task migrations:diff -- NAME="add_products_table"

# 3. Review migration
cat internal/database/migrations/*_add_products_table.sql

# 4. Apply migrations
task migrations:apply -- DB_URL="postgres://user:pass@prod-db:5432/dbname"

# 5. Check status
task migrations:status
```

---

## Key Benefits

### 1. **Declarative Schema Management**
- Define desired state in SQL files
- Atlas automatically computes and applies differences
- Perfect for rapid development iterations

### 2. **Automatic Migration Generation**
- No need to write migration SQL manually
- Atlas generates migrations from schema diffs
- Reduces human error

### 3. **Safety Features**
- Migration linting catches issues before deployment
- Dev database for safe planning
- Hash verification ensures migration integrity

### 4. **Multi-Environment Support**
- Different configurations for local, dev, prod
- Environment-specific variables
- Consistent workflow across environments

### 5. **Version Control Friendly**
- Migration files are versioned and committed
- Clear audit trail of schema changes
- Team collaboration support

---

## Migration Approaches Explained

### Declarative (Development)
**How it works:** You define the desired schema, Atlas syncs the database to match.

**Best for:**
- Local development
- Prototyping
- Quick iterations

**Commands:**
```bash
task db:apply    # Sync database to schema files
```

### Versioned Migrations (Production)
**How it works:** Atlas generates sequential migration files that are applied in order.

**Best for:**
- Production deployments
- Team collaboration
- Audit trails
- Rollbacks

**Commands:**
```bash
task migrations:diff -- NAME="feature"  # Generate migration
task migrations:apply                   # Apply migrations
```

---

## Directory Structure

```
apps/backend/internal/database/
├── schema/                    # Desired state (declarative)
│   ├── 00_extensions.sql
│   ├── 01_store_owner.sql
│   └── 02_products.sql       # Add new schema files here
├── migrations/                # Versioned migrations
│   ├── 20240101000000_setup.sql
│   ├── 20240102000000_add_products.sql
│   └── atlas.sum             # Hash file (auto-generated)
├── queries/                   # SQLC queries
│   └── products.sql
└── dbgen/                     # Generated Go code (by SQLC)
    ├── db.go
    ├── models.go
    └── products.sql.go
```

---

## Prerequisites

### Install Atlas

```bash
# macOS
brew install ariga/tap/atlas

# Linux
curl -sSf https://atlasgo.sh | sh

# Verify
atlas version
```

### Install Task (if not installed)

```bash
# macOS
brew install go-task

# Linux
sh -c "$(curl --location https://taskfile.dev/install.sh)" -- -d -b ~/.local/bin
```

---

## Testing the Setup

### 1. Verify Atlas Installation
```bash
cd apps/backend
atlas version
```

### 2. Check Database Connection
```bash
psql -h localhost -U postgres -d boilerplate -c "SELECT 1"
```

### 3. Inspect Current Schema
```bash
task db:inspect -- DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"
```

### 4. Apply Schema
```bash
task db:apply -- DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"
```

---

## Quick Start Commands

```bash
# Navigate to backend
cd apps/backend

# See all available commands
task help

# Apply schema changes
task db:apply

# Generate migration from schema changes
task migrations:diff -- NAME="your_feature"

# Apply migrations
task migrations:apply

# Check migration status
task migrations:status
```

---

## Documentation Files

1. **[ATLAS_MIGRATION_GUIDE.md](apps/backend/ATLAS_MIGRATION_GUIDE.md)** - Complete guide (543 lines)
2. **[ATLAS_QUICK_REFERENCE.sh](apps/backend/ATLAS_QUICK_REFERENCE.sh)** - Copy-paste commands (172 lines)
3. **[Taskfile.yml](apps/backend/Taskfile.yml)** - All migration commands
4. **[atlas.hcl](apps/backend/atlas.hcl)** - Atlas configuration

---

## Migration from Old System

If you were using `golang-migrate` before:

### Old Commands → New Commands

| Old Command | New Command |
|-------------|-------------|
| `task migrations:up` | `task migrations:apply` |
| `task migrations:down` | `task migrations:down` |
| `task migrations:new -- NAME=x` | `task migrations:diff -- NAME=x` |
| `task schema:apply` | `task db:apply` |

### Migration Path

1. Keep existing migration files in `internal/database/migrations/`
2. Start using Atlas for new migrations
3. Atlas will respect existing migration state

---

## Support & Resources

- **Atlas Documentation:** https://atlasgo.io/docs
- **Atlas CLI Reference:** https://atlasgo.io/cli-reference
- **Project Guide:** [ATLAS_MIGRATION_GUIDE.md](apps/backend/ATLAS_MIGRATION_GUIDE.md)
- **Quick Reference:** [ATLAS_QUICK_REFERENCE.sh](apps/backend/ATLAS_QUICK_REFERENCE.sh)

---

## Next Steps

1. ✅ Atlas is fully configured
2. ✅ Taskfile commands are updated
3. ✅ Documentation is complete
4. 🔄 Install Atlas if not already installed: `curl -sSf https://atlasgo.sh | sh`
5. 🔄 Test the setup: `task db:apply`
6. 🔄 Start using Atlas for your next schema change!

---

**You're all set to use Atlas for database migrations!** 🎉
