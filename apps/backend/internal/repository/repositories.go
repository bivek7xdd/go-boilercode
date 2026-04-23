package repository

import (
	"github.com/sriniously/go-boilerplate/internal/database/dbgen"
	"github.com/sriniously/go-boilerplate/internal/server"
)

type Repositories struct {
	db      dbgen.DBTX
	Queries *dbgen.Queries
}

func NewRepositories(s *server.Server) *Repositories {
	return &Repositories{
		db:      s.DB.Pool,
		Queries: dbgen.New(s.DB.Pool),
	}
}
