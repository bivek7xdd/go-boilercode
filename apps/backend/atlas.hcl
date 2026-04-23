// Atlas configuration file for database schema management
// See: https://atlasgo.io/docs/getting-started/what-is-atlas

variable "database_url" {
  type        = string
  default     = "postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"
  description = "The database URL to connect to"
  sensitive   = true
}

variable "dev_database_url" {
  type        = string
  default     = "docker://postgres/15/dev"
  description = "The dev database URL (for linting and planning)"
}

// Define the database schema from SQL files
schema "schema" {
  path = "file://internal/database/schema"
}

// Environment configuration
env "local" {
  url = var.database_url
  dev = var.dev_database_url
  migration {
    dir = "file://internal/database/migrations"
  }
}

env "dev" {
  url = var.database_url
  dev = var.dev_database_url
  migration {
    dir = "file://internal/database/migrations"
  }
}

env "prod" {
  url = var.database_url
  dev = var.dev_database_url
  migration {
    dir = "file://internal/database/migrations"
  }
}
