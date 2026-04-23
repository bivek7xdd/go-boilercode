package router

import (
	"github.com/labstack/echo/v4"
	"github.com/sriniously/go-boilerplate/internal/handler"
	"github.com/sriniously/go-boilerplate/internal/service"
)

func registerAPIRoutes(v1 *echo.Group, h *handler.Handlers, services *service.Services) {
	// Example API route - replace with actual routes as needed
	// v1.GET("/health", h.Health.CheckHealth)

	// Add your API v1 routes here
	// Example:
	// users := v1.Group("/users")
	// users.GET("", h.Users.ListUsers)
	// users.POST("", h.Users.CreateUser)

	_ = h        // Suppress unused parameter warning
	_ = services // Suppress unused parameter warning
}
