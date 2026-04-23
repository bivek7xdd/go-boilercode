package database

import (
	"context"

	"github.com/rs/zerolog"
	"github.com/sriniously/go-boilerplate/internal/config"
)

func Migrate(ctx context.Context, logger *zerolog.Logger, cfg *config.Config) error {
	logger.Info().Msg("Schema management is handled by Atlas (task schema:apply) using internal/database/schema")
	return nil
}
