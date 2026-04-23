# Feature Development Workflow Guide

This guide walks you through the complete process of adding a new feature to the go-boilerplate project, from database schema to API endpoint. We'll build a practical example: **adding a "Products" feature** with full CRUD operations.

## Table of Contents
- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Step-by-Step Example: Adding Products Feature](#step-by-step-example-adding-products-feature)
  - [Step 1: Database Schema](#step-1-database-schema)
  - [Step 2: SQL Queries](#step-2-sql-queries)
  - [Step 3: Generate Type-Safe Code](#step-3-generate-type-safe-code)
  - [Step 4: Create Models](#step-4-create-models)
  - [Step 5: Extend Repository Layer](#step-5-extend-repository-layer)
  - [Step 6: Create Service Layer](#step-6-create-service-layer)
  - [Step 7: Create Handler](#step-7-create-handler)
  - [Step 8: Register Routes](#step-8-register-routes)
  - [Step 9: Add Validation](#step-9-add-validation)
  - [Step 10: Write Tests](#step-10-write-tests)
  - [Step 11: Test the Feature](#step-11-test-the-feature)
- [Best Practices](#best-practices)
- [Common Patterns](#common-patterns)
- [Troubleshooting](#troubleshooting)

---

## Overview

The boilerplate follows **Clean Architecture** principles with these layers:

```
HTTP Request -> Handler -> Service -> Repository -> Database
                |           |           |
             Validation  Business    Data Access
             Logic       Logic       Logic
```

**Key Principles:**
- Each layer has a single responsibility
- Dependencies point inward (handlers depend on services, services depend on repositories)
- Business logic is isolated from infrastructure
- All database queries are type-safe via SQLC

---

## Prerequisites

Before starting, ensure you have:
- PostgreSQL running locally
- Redis running locally  
- Go 1.24+ installed
- `sqlc` CLI installed
- `atlas` CLI installed (for database migrations)
- Understanding of the project structure (see README.md)

---

## Step-by-Step Example: Adding Products Feature

We'll create a complete Products feature with:
- Database table with migrations
- CRUD operations (Create, Read, Update, Delete)
- Input validation
- Error handling
- OpenAPI documentation
- Tests

### Step 1: Database Schema

Create the schema file for the products table:

**File:** `apps/backend/internal/database/schema/02_products.sql`

```sql
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    category VARCHAR(100),
    sku VARCHAR(100) UNIQUE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- Index for common queries
CREATE INDEX idx_products_category ON products(category) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_sku ON products(sku) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_is_active ON products(is_active) WHERE deleted_at IS NULL;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

**Key Points:**
- Use UUIDs for primary keys (security, distributed systems friendly)
- Add soft delete with `deleted_at`
- Include constraints (CHECK, UNIQUE)
- Add indexes for performance
- Auto-update `updated_at` timestamp

---

### Step 2: SQL Queries

Create the SQL queries file that SQLC will use to generate type-safe Go code:

**File:** `apps/backend/internal/database/queries/products.sql`

```sql
-- name: CreateProduct :one
INSERT INTO products (
    name, description, price, stock_quantity, category, sku
) VALUES (
    $1, $2, $3, $4, $5, $6
) RETURNING *;

-- name: GetProductByID :one
SELECT * FROM products 
WHERE id = $1 AND deleted_at IS NULL;

-- name: GetProductBySKU :one
SELECT * FROM products 
WHERE sku = $1 AND deleted_at IS NULL;

-- name: ListProducts :many
SELECT * FROM products 
WHERE deleted_at IS NULL
ORDER BY created_at DESC
LIMIT $1 OFFSET $2;

-- name: ListProductsByCategory :many
SELECT * FROM products 
WHERE category = $1 AND deleted_at IS NULL
ORDER BY created_at DESC
LIMIT $2 OFFSET $3;

-- name: UpdateProduct :one
UPDATE products 
SET 
    name = COALESCE(sqlc.narg('name'), name),
    description = COALESCE(sqlc.narg('description'), description),
    price = COALESCE(sqlc.narg('price'), price),
    stock_quantity = COALESCE(sqlc.narg('stock_quantity'), stock_quantity),
    category = COALESCE(sqlc.narg('category'), category),
    is_active = COALESCE(sqlc.narg('is_active'), is_active)
WHERE id = $1 AND deleted_at IS NULL
RETURNING *;

-- name: DeleteProduct :exec
UPDATE products 
SET deleted_at = NOW()
WHERE id = $1 AND deleted_at IS NULL;

-- name: ProductExists :one
SELECT EXISTS(
    SELECT 1 FROM products 
    WHERE id = $1 AND deleted_at IS NULL
);
```

**SQLC Annotations Explained:**
- `:one` - Returns a single row
- `:many` - Returns multiple rows
- `:exec` - Executes without returning data
- `:execrows` - Returns number of affected rows
- `sqlc.narg()` - Nullable argument for partial updates

---

### Step 3: Generate Type-Safe Code

Run SQLC to generate Go code from your SQL queries:

```bash
cd apps/backend
task sqlc:generate
```

This generates three files in `internal/database/dbgen/`:
- `products.sql.go` - Query methods
- `models.go` - Database models (updated)
- `db.go` - Database interface

**Generated Model Example:**
```go
type Product struct {
    ID            uuid.UUID      `json:"id"`
    Name          string         `json:"name"`
    Description   sql.NullString `json:"description"`
    Price         float64        `json:"price"`
    StockQuantity int32          `json:"stock_quantity"`
    Category      sql.NullString `json:"category"`
    Sku           string         `json:"sku"`
    IsActive      bool           `json:"is_active"`
    CreatedAt     time.Time      `json:"created_at"`
    UpdatedAt     time.Time      `json:"updated_at"`
    DeletedAt     pgtype.Timestz `json:"deleted_at,omitempty"`
}
```

---

### Step 4: Create Models

Create request/response models for the API layer:

**File:** `apps/backend/internal/model/product.go`

```go
package model

import "github.com/google/uuid"

// CreateProductRequest represents the request body for creating a product
type CreateProductRequest struct {
    Name          string  `json:"name" validate:"required,max=255"`
    Description   string  `json:"description" validate:"max=1000"`
    Price         float64 `json:"price" validate:"required,gt=0"`
    StockQuantity int     `json:"stock_quantity" validate:"required,gte=0"`
    Category      string  `json:"category" validate:"max=100"`
    SKU           string  `json:"sku" validate:"required,max=100"`
}

// UpdateProductRequest represents the request body for updating a product
type UpdateProductRequest struct {
    Name          *string  `json:"name,omitempty" validate:"omitempty,max=255"`
    Description   *string  `json:"description,omitempty" validate:"omitempty,max=1000"`
    Price         *float64 `json:"price,omitempty" validate:"omitempty,gt=0"`
    StockQuantity *int     `json:"stock_quantity,omitempty" validate:"omitempty,gte=0"`
    Category      *string  `json:"category,omitempty" validate:"omitempty,max=100"`
    IsActive      *bool    `json:"is_active,omitempty"`
}

// ProductResponse represents the response body for a product
type ProductResponse struct {
    ID            uuid.UUID `json:"id"`
    Name          string    `json:"name"`
    Description   string    `json:"description,omitempty"`
    Price         float64   `json:"price"`
    StockQuantity int       `json:"stock_quantity"`
    Category      string    `json:"category,omitempty"`
    SKU           string    `json:"sku"`
    IsActive      bool      `json:"is_active"`
    CreatedAt     string    `json:"created_at"`
    UpdatedAt     string    `json:"updated_at"`
}

// ListProductsResponse represents the response for listing products
type ListProductsResponse struct {
    Products []ProductResponse `json:"products"`
    Total    int               `json:"total"`
    Limit    int               `json:"limit"`
    Offset   int               `json:"offset"`
}

// ProductPathParams represents the URL path parameters
type ProductPathParams struct {
    ID string `param:"id" validate:"required,uuid"`
}
```

**Key Points:**
- Separate request and response models
- Use validation tags
- Use pointers for optional fields in updates
- Transform database types to JSON-friendly types in responses

---

### Step 5: Extend Repository Layer

Create the repository to handle data access:

**File:** `apps/backend/internal/repository/product.go`

```go
package repository

import (
    "context"
    "database/sql"
    "fmt"

    "github.com/google/uuid"
    "github.com/sriniously/go-boilerplate/internal/database/dbgen"
    "github.com/sriniously/go-boilerplate/internal/errs"
)

type ProductRepository struct {
    db      dbgen.DBTX
    queries *dbgen.Queries
}

func NewProductRepository(db dbgen.DBTX, queries *dbgen.Queries) *ProductRepository {
    return &ProductRepository{
        db:      db,
        queries: queries,
    }
}

func (r *ProductRepository) Create(ctx context.Context, args dbgen.CreateProductParams) (*dbgen.Product, error) {
    product, err := r.queries.CreateProduct(ctx, args)
    if err != nil {
        return nil, errs.NewDatabaseError("failed to create product", err)
    }
    return &product, nil
}

func (r *ProductRepository) GetByID(ctx context.Context, id uuid.UUID) (*dbgen.Product, error) {
    product, err := r.queries.GetProductByID(ctx, id)
    if err != nil {
        if err == sql.ErrNoRows {
            return nil, errs.NewNotFoundError("product not found")
        }
        return nil, errs.NewDatabaseError("failed to get product", err)
    }
    return &product, nil
}

func (r *ProductRepository) GetBySKU(ctx context.Context, sku string) (*dbgen.Product, error) {
    product, err := r.queries.GetProductBySKU(ctx, sku)
    if err != nil {
        if err == sql.ErrNoRows {
            return nil, nil // Not found is OK for SKU checks
        }
        return nil, errs.NewDatabaseError("failed to get product by SKU", err)
    }
    return &product, nil
}

func (r *ProductRepository) List(ctx context.Context, limit, offset int32) ([]dbgen.Product, error) {
    products, err := r.queries.ListProducts(ctx, dbgen.ListProductsParams{
        Limit:  limit,
        Offset: offset,
    })
    if err != nil {
        return nil, errs.NewDatabaseError("failed to list products", err)
    }
    return products, nil
}

func (r *ProductRepository) Update(ctx context.Context, args dbgen.UpdateProductParams) (*dbgen.Product, error) {
    product, err := r.queries.UpdateProduct(ctx, args)
    if err != nil {
        if err == sql.ErrNoRows {
            return nil, errs.NewNotFoundError("product not found")
        }
        return nil, errs.NewDatabaseError("failed to update product", err)
    }
    return &product, nil
}

func (r *ProductRepository) Delete(ctx context.Context, id uuid.UUID) error {
    err := r.queries.DeleteProduct(ctx, id)
    if err != nil {
        if err == sql.ErrNoRows {
            return errs.NewNotFoundError("product not found")
        }
        return errs.NewDatabaseError("failed to delete product", err)
    }
    return nil
}

func (r *ProductRepository) Exists(ctx context.Context, id uuid.UUID) (bool, error) {
    exists, err := r.queries.ProductExists(ctx, id)
    if err != nil {
        return false, errs.NewDatabaseError("failed to check product existence", err)
    }
    return exists, nil
}
```

**Register the repository in Repositories:**

**File:** `apps/backend/internal/repository/repositories.go`

```go
type Repositories struct {
    db      dbgen.DBTX
    Queries *dbgen.Queries
    Product *ProductRepository
}

func NewRepositories(s *server.Server) *Repositories {
    repos := &Repositories{
        db:      s.DB.Pool,
        Queries: dbgen.New(s.DB.Pool),
    }
    
    // Initialize repositories
    repos.Product = NewProductRepository(repos.db, repos.Queries)
    
    return repos
}
```

---

### Step 6: Create Service Layer

Create the service to handle business logic:

**File:** `apps/backend/internal/service/product.go`

```go
package service

import (
    "context"
    "database/sql"

    "github.com/google/uuid"
    "github.com/sriniously/go-boilerplate/internal/database/dbgen"
    "github.com/sriniously/go-boilerplate/internal/errs"
    "github.com/sriniously/go-boilerplate/internal/model"
    "github.com/sriniously/go-boilerplate/internal/repository"
    "github.com/sriniously/go-boilerplate/internal/server"
)

type ProductService struct {
    server *server.Server
    repo   *repository.ProductRepository
}

func NewProductService(s *server.Server, repo *repository.ProductRepository) *ProductService {
    return &ProductService{
        server: s,
        repo:   repo,
    }
}

func (s *ProductService) Create(ctx context.Context, req *model.CreateProductRequest) (*model.ProductResponse, error) {
    // Check if SKU already exists
    existing, err := s.repo.GetBySKU(ctx, req.SKU)
    if err != nil {
        return nil, err
    }
    if existing != nil {
        return nil, errs.NewConflictError("product with this SKU already exists")
    }

    // Create product
    product, err := s.repo.Create(ctx, dbgen.CreateProductParams{
        Name:          req.Name,
        Description:   sql.NullString{String: req.Description, Valid: req.Description != ""},
        Price:         req.Price,
        StockQuantity: int32(req.StockQuantity),
        Category:      sql.NullString{String: req.Category, Valid: req.Category != ""},
        Sku:           req.SKU,
    })
    if err != nil {
        return nil, err
    }

    return s.toResponse(product), nil
}

func (s *ProductService) GetByID(ctx context.Context, id uuid.UUID) (*model.ProductResponse, error) {
    product, err := s.repo.GetByID(ctx, id)
    if err != nil {
        return nil, err
    }
    return s.toResponse(product), nil
}

func (s *ProductService) List(ctx context.Context, limit, offset int) ([]model.ProductResponse, error) {
    products, err := s.repo.List(ctx, int32(limit), int32(offset))
    if err != nil {
        return nil, err
    }

    responses := make([]model.ProductResponse, len(products))
    for i, product := range products {
        responses[i] = *s.toResponse(&product)
    }

    return responses, nil
}

func (s *ProductService) Update(ctx context.Context, id uuid.UUID, req *model.UpdateProductRequest) (*model.ProductResponse, error) {
    // Check if product exists
    exists, err := s.repo.Exists(ctx, id)
    if err != nil {
        return nil, err
    }
    if !exists {
        return nil, errs.NewNotFoundError("product not found")
    }

    // Update product
    product, err := s.repo.Update(ctx, dbgen.UpdateProductParams{
        ID:              id,
        Name:            toNullString(req.Name),
        Description:     toNullString(req.Description),
        Price:           toNullFloat64(req.Price),
        StockQuantity:   toNullInt32(req.StockQuantity),
        Category:        toNullString(req.Category),
        IsActive:        toNullBool(req.IsActive),
    })
    if err != nil {
        return nil, err
    }

    return s.toResponse(product), nil
}

func (s *ProductService) Delete(ctx context.Context, id uuid.UUID) error {
    return s.repo.Delete(ctx, id)
}

// Helper function to convert database model to response model
func (s *ProductService) toResponse(product *dbgen.Product) *model.ProductResponse {
    resp := &model.ProductResponse{
        ID:            product.ID,
        Name:          product.Name,
        Price:         product.Price,
        StockQuantity: int(product.StockQuantity),
        SKU:           product.Sku,
        IsActive:      product.IsActive,
        CreatedAt:     product.CreatedAt.Format("2006-01-02T15:04:05Z"),
        UpdatedAt:     product.UpdatedAt.Format("2006-01-02T15:04:05Z"),
    }

    if product.Description.Valid {
        resp.Description = product.Description.String
    }
    if product.Category.Valid {
        resp.Category = product.Category.String
    }

    return resp
}

// Helper functions for nullable fields
func toNullString(s *string) sql.NullString {
    if s == nil {
        return sql.NullString{Valid: false}
    }
    return sql.NullString{String: *s, Valid: true}
}

func toNullFloat64(f *float64) sql.NullFloat64 {
    if f == nil {
        return sql.NullFloat64{Valid: false}
    }
    return sql.NullFloat64{Float64: *f, Valid: true}
}

func toNullInt32(i *int) sql.NullInt32 {
    if i == nil {
        return sql.NullInt32{Valid: false}
    }
    return sql.NullInt32{Int32: int32(*i), Valid: true}
}

func toNullBool(b *bool) sql.NullBool {
    if b == nil {
        return sql.NullBool{Valid: false}
    }
    return sql.NullBool{Bool: *b, Valid: true}
}
```

**Register the service in Services:**

**File:** `apps/backend/internal/service/services.go`

```go
type Services struct {
    Auth    *AuthService
    Job     *job.JobService
    Repo    *repository.Repositories
    Product *ProductService
}

func NewServices(s *server.Server, repos *repository.Repositories) (*Services, error) {
    authService := NewAuthService(s)
    productService := NewProductService(s, repos.Product)

    return &Services{
        Job:     s.Job,
        Auth:    authService,
        Repo:    repos,
        Product: productService,
    }, nil
}
```

---

### Step 7: Create Handler

Create the HTTP handler:

**File:** `apps/backend/internal/handler/product.go`

```go
package handler

import (
    "net/http"
    "strconv"

    "github.com/google/uuid"
    "github.com/labstack/echo/v4"
    "github.com/sriniously/go-boilerplate/internal/middleware"
    "github.com/sriniously/go-boilerplate/internal/model"
    "github.com/sriniously/go-boilerplate/internal/server"
    "github.com/sriniously/go-boilerplate/internal/service"
)

type ProductHandler struct {
    Handler
    service *service.ProductService
}

func NewProductHandler(s *server.Server, service *service.ProductService) *ProductHandler {
    return &ProductHandler{
        Handler: NewHandler(s),
        service: service,
    }
}

// CreateProduct handles POST /api/v1/products
func (h *ProductHandler) CreateProduct(c echo.Context) error {
    ctx := c.Request().Context()
    logger := middleware.GetLogger(c)

    var req model.CreateProductRequest
    if err := c.Bind(&req); err != nil {
        return h.BadRequest(c, "Invalid request body")
    }

    if err := h.Validate.Struct(&req); err != nil {
        return h.ValidationError(c, err)
    }

    product, err := h.service.Create(ctx, &req)
    if err != nil {
        logger.Error().Err(err).Msg("Failed to create product")
        return h.HandleServiceError(c, err)
    }

    return c.JSON(http.StatusCreated, product)
}

// GetProduct handles GET /api/v1/products/:id
func (h *ProductHandler) GetProduct(c echo.Context) error {
    ctx := c.Request().Context()
    logger := middleware.GetLogger(c)

    var pathParams model.ProductPathParams
    if err := c.Bind(&pathParams); err != nil {
        return h.BadRequest(c, "Invalid product ID")
    }

    if err := h.Validate.Struct(&pathParams); err != nil {
        return h.ValidationError(c, err)
    }

    id, err := uuid.Parse(pathParams.ID)
    if err != nil {
        return h.BadRequest(c, "Invalid product ID format")
    }

    product, err := h.service.GetByID(ctx, id)
    if err != nil {
        logger.Error().Err(err).Str("product_id", id.String()).Msg("Failed to get product")
        return h.HandleServiceError(c, err)
    }

    return c.JSON(http.StatusOK, product)
}

// ListProducts handles GET /api/v1/products
func (h *ProductHandler) ListProducts(c echo.Context) error {
    ctx := c.Request().Context()
    logger := middleware.GetLogger(c)

    limit, _ := strconv.Atoi(c.QueryParam("limit"))
    offset, _ := strconv.Atoi(c.QueryParam("offset"))

    if limit <= 0 {
        limit = 20
    }
    if offset < 0 {
        offset = 0
    }

    products, err := h.service.List(ctx, limit, offset)
    if err != nil {
        logger.Error().Err(err).Msg("Failed to list products")
        return h.HandleServiceError(c, err)
    }

    return c.JSON(http.StatusOK, map[string]interface{}{
        "products": products,
        "limit":    limit,
        "offset":   offset,
    })
}

// UpdateProduct handles PUT /api/v1/products/:id
func (h *ProductHandler) UpdateProduct(c echo.Context) error {
    ctx := c.Request().Context()
    logger := middleware.GetLogger(c)

    var pathParams model.ProductPathParams
    if err := c.Bind(&pathParams); err != nil {
        return h.BadRequest(c, "Invalid product ID")
    }

    if err := h.Validate.Struct(&pathParams); err != nil {
        return h.ValidationError(c, err)
    }

    id, err := uuid.Parse(pathParams.ID)
    if err != nil {
        return h.BadRequest(c, "Invalid product ID format")
    }

    var req model.UpdateProductRequest
    if err := c.Bind(&req); err != nil {
        return h.BadRequest(c, "Invalid request body")
    }

    if err := h.Validate.Struct(&req); err != nil {
        return h.ValidationError(c, err)
    }

    product, err := h.service.Update(ctx, id, &req)
    if err != nil {
        logger.Error().Err(err).Str("product_id", id.String()).Msg("Failed to update product")
        return h.HandleServiceError(c, err)
    }

    return c.JSON(http.StatusOK, product)
}

// DeleteProduct handles DELETE /api/v1/products/:id
func (h *ProductHandler) DeleteProduct(c echo.Context) error {
    ctx := c.Request().Context()
    logger := middleware.GetLogger(c)

    var pathParams model.ProductPathParams
    if err := c.Bind(&pathParams); err != nil {
        return h.BadRequest(c, "Invalid product ID")
    }

    if err := h.Validate.Struct(&pathParams); err != nil {
        return h.ValidationError(c, err)
    }

    id, err := uuid.Parse(pathParams.ID)
    if err != nil {
        return h.BadRequest(c, "Invalid product ID format")
    }

    if err := h.service.Delete(ctx, id); err != nil {
        logger.Error().Err(err).Str("product_id", id.String()).Msg("Failed to delete product")
        return h.HandleServiceError(c, err)
    }

    return c.NoContent(http.StatusNoContent)
}
```

**Register the handler in Handlers:**

**File:** `apps/backend/internal/handler/handlers.go`

```go
type Handlers struct {
    Health  *HealthHandler
    OpenAPI *OpenAPIHandler
    Product *ProductHandler
}

func NewHandlers(s *server.Server, services *service.Services) *Handlers {
    return &Handlers{
        Health:  NewHealthHandler(s),
        OpenAPI: NewOpenAPIHandler(s),
        Product: NewProductHandler(s, services.Product),
    }
}
```

---

### Step 8: Register Routes

Add the routes to the API router:

**File:** `apps/backend/internal/router/api.go`

```go
func registerAPIRoutes(v1 *echo.Group, h *handler.Handlers, services *service.Services) {
    // Product routes
    products := v1.Group("/products")
    products.POST("", h.Product.CreateProduct)
    products.GET("", h.Product.ListProducts)
    products.GET("/:id", h.Product.GetProduct)
    products.PUT("/:id", h.Product.UpdateProduct)
    products.DELETE("/:id", h.Product.DeleteProduct)
}
```

---

### Step 9: Add Validation

The validation is already handled in the handler using struct tags. The boilerplate includes a validation utility that automatically validates requests.

**Example validation errors are automatically formatted:**
```json
{
  "error": "Validation failed",
  "details": [
    {
      "field": "name",
      "message": "name is required"
    },
    {
      "field": "price",
      "message": "price must be greater than 0"
    }
  ]
}
```

---

### Step 10: Write Tests

Create comprehensive tests for your feature:

**File:** `apps/backend/internal/handler/product_test.go`

```go
package handler_test

import (
    "bytes"
    "encoding/json"
    "net/http"
    "net/http/httptest"
    "testing"

    "github.com/sriniously/go-boilerplate/internal/model"
    "github.com/sriniously/go-boilerplate/internal/testing"
    "github.com/stretchr/testify/assert"
)

func TestCreateProduct(t *testing.T) {
    // Setup test server
    srv := testing.NewTestServer(t)
    defer srv.Close()

    // Test data
    req := model.CreateProductRequest{
        Name:          "Test Product",
        Description:   "A test product",
        Price:         29.99,
        StockQuantity: 100,
        Category:      "Electronics",
        SKU:           "TEST-001",
    }

    body, _ := json.Marshal(req)

    // Make request
    w := httptest.NewRecorder()
    r := httptest.NewRequest(http.MethodPost, "/api/v1/products", bytes.NewBuffer(body))
    r.Header.Set("Content-Type", "application/json")

    srv.Echo.ServeHTTP(w, r)

    // Assertions
    assert.Equal(t, http.StatusCreated, w.Code)
    
    var response model.ProductResponse
    err := json.Unmarshal(w.Body.Bytes(), &response)
    assert.NoError(t, err)
    assert.Equal(t, req.Name, response.Name)
    assert.Equal(t, req.SKU, response.SKU)
    assert.Equal(t, req.Price, response.Price)
}

func TestGetProduct(t *testing.T) {
    srv := testing.NewTestServer(t)
    defer srv.Close()

    // Create a product first
    createReq := model.CreateProductRequest{
        Name:          "Test Product",
        Price:         29.99,
        StockQuantity: 100,
        SKU:           "TEST-002",
    }
    body, _ := json.Marshal(createReq)
    
    createW := httptest.NewRecorder()
    createR := httptest.NewRequest(http.MethodPost, "/api/v1/products", bytes.NewBuffer(body))
    createR.Header.Set("Content-Type", "application/json")
    srv.Echo.ServeHTTP(createW, createR)

    var created model.ProductResponse
    json.Unmarshal(createW.Body.Bytes(), &created)

    // Get the product
    w := httptest.NewRecorder()
    r := httptest.NewRequest(http.MethodGet, "/api/v1/products/"+created.ID.String(), nil)
    srv.Echo.ServeHTTP(w, r)

    assert.Equal(t, http.StatusOK, w.Code)
    
    var response model.ProductResponse
    json.Unmarshal(w.Body.Bytes(), &response)
    assert.Equal(t, created.ID, response.ID)
}

func TestCreateProductDuplicateSKU(t *testing.T) {
    srv := testing.NewTestServer(t)
    defer srv.Close()

    req := model.CreateProductRequest{
        Name:          "Test Product",
        Price:         29.99,
        StockQuantity: 100,
        SKU:           "DUPLICATE-SKU",
    }

    // Create first product
    body, _ := json.Marshal(req)
    w1 := httptest.NewRecorder()
    r1 := httptest.NewRequest(http.MethodPost, "/api/v1/products", bytes.NewBuffer(body))
    r1.Header.Set("Content-Type", "application/json")
    srv.Echo.ServeHTTP(w1, r1)
    assert.Equal(t, http.StatusCreated, w1.Code)

    // Try to create second product with same SKU
    w2 := httptest.NewRecorder()
    r2 := httptest.NewRequest(http.MethodPost, "/api/v1/products", bytes.NewBuffer(body))
    r2.Header.Set("Content-Type", "application/json")
    srv.Echo.ServeHTTP(w2, r2)
    
    assert.Equal(t, http.StatusConflict, w2.Code)
}
```

**Run tests:**
```bash
cd apps/backend
task test
```

---

### Step 11: Test the Feature

1. **Apply database schema:**
```bash
cd apps/backend

# Option 1: Declarative (development)
task db:apply -- DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"

# Option 2: Versioned migrations (production)
task migrations:apply -- DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"
```

2. **Start the server:**
```bash
task run
```

3. **Test with curl:**

```bash
# Create a product
curl -X POST http://localhost:8080/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Laptop",
    "description": "High-performance laptop",
    "price": 999.99,
    "stock_quantity": 50,
    "category": "Electronics",
    "sku": "LAPTOP-001"
  }'

# Get all products
curl http://localhost:8080/api/v1/products

# Get a specific product
curl http://localhost:8080/api/v1/products/{product-id}

# Update a product
curl -X PUT http://localhost:8080/api/v1/products/{product-id} \
  -H "Content-Type: application/json" \
  -d '{
    "price": 899.99,
    "stock_quantity": 45
  }'

# Delete a product
curl -X DELETE http://localhost:8080/api/v1/products/{product-id}
```

---

## Best Practices

### 1. **Error Handling**
- Use the `errs` package for consistent error types
- Never expose internal errors to clients
- Log errors with context (request ID, user ID, etc.)

### 2. **Validation**
- Always validate input at the handler layer
- Use struct tags for validation rules
- Provide clear validation error messages

### 3. **Database Queries**
- Use SQLC for type-safe queries
- Handle `sql.ErrNoRows` appropriately
- Use transactions for multi-step operations

### 4. **Security**
- Use parameterized queries (SQLC does this automatically)
- Validate and sanitize all inputs
- Implement proper authorization checks
- Use UUIDs instead of sequential IDs

### 5. **Performance**
- Add appropriate database indexes
- Use pagination for list endpoints
- Implement caching when appropriate
- Monitor slow queries

### 6. **Testing**
- Write tests for all business logic
- Use test containers for database tests
- Test both happy path and error cases
- Mock external dependencies

---

## Common Patterns

### Pagination
```go
limit := 20
offset := 0
if l := c.QueryParam("limit"); l != "" {
    limit, _ = strconv.Atoi(l)
}
if o := c.QueryParam("offset"); o != "" {
    offset, _ = strconv.Atoi(o)
}
```

### Soft Delete
```sql
UPDATE table SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL;
```

### Partial Updates
```go
SET name = COALESCE(sqlc.narg('name'), name)
```

### Error Wrapping
```go
if err != nil {
    return nil, errs.NewDatabaseError("failed to create X", err)
}
```

---

## Troubleshooting

### Database Migration Issues

**Using Atlas (Recommended):**
```bash
# See differences between schema and database
task db:diff

# Apply schema changes
task db:apply

# Check migration status
task migrations:status

# View full guide
cat apps/backend/ATLAS_MIGRATION_GUIDE.md
```

**Common Atlas Issues:**

```bash
# Atlas is not installed
curl -sSf https://atlasgo.sh | sh

# Database connection failed
psql -h localhost -U postgres -d boilerplate -c "SELECT 1"

# Schema drift detected
task db:diff
task db:apply

# Migration hash invalid
task migrations:hash
```

### SQLC Generation Fails
```bash
# Check SQL syntax
sqlc generate

# Verify sqlc.yaml configuration
cat sqlc.yaml
```

**See [ATLAS_MIGRATION_GUIDE.md](apps/backend/ATLAS_MIGRATION_GUIDE.md) for complete Atlas troubleshooting.**

### Database Connection Issues

```bash
# Test connection
psql -h localhost -U postgres -d boilerplate

# Check environment variables
echo $BOILERPLATE_DATABASE_HOST
echo $BOILERPLATE_DATABASE_PORT
```

### Common Errors

**"relation does not exist"**
- Apply schema: `task db:apply`
- Or apply migrations: `task migrations:apply`

**"duplicate key value violates unique constraint"**
- Check for unique constraints
- Handle conflict errors in service layer

**"invalid UUID format"**
- Validate UUID format in request
- Use `uuid.Parse()` with error handling

---

## Next Steps

After completing a feature:
1. Update OpenAPI documentation
2. Add integration tests
3. Review code with team
4. Update README if needed
5. Deploy to staging environment
6. Monitor in production

---

## Quick Reference

### File Structure for New Feature
```
internal/
├── database/
│   ├── schema/02_<feature>.sql
│   └── queries/<feature>.sql
├── model/
│   └── <feature>.go
├── repository/
│   └── <feature>.go
├── service/
│   └── <feature>.go
└── handler/
    └── <feature>.go
```

### Command Checklist
```bash
# 1. Create schema files in internal/database/schema/

# 2. Apply schema to database (development)
task db:apply

# OR generate versioned migration (production)
task migrations:diff -- NAME="feature_name"
task migrations:apply

# 3. Create SQL queries in internal/database/queries/

# 4. Generate SQLC code
task sqlc:generate

# 5. Run tests
task test

# 6. Start server
task run
```

---

Happy coding! 🚀
