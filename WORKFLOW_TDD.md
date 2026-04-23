# Feature Development Workflow Guide (TDD-Focused)

This guide walks you through the complete **Test-Driven Development (TDD)** process of adding a new feature to the go-boilerplate project. We'll build a practical example: **adding a "Products" feature** with full CRUD operations.

## Table of Contents
- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [TDD Cycle](#tdd-cycle)
- [Step-by-Step Example: Adding Products Feature](#step-by-step-example-adding-products-feature)
  - [Step 1: Write Failing Tests First](#step-1-write-failing-tests-first)
  - [Step 2: Database Schema](#step-2-database-schema)
  - [Step 3: SQL Queries](#step-3-sql-queries)
  - [Step 4: Generate Type-Safe Code](#step-4-generate-type-safe-code)
  - [Step 5: Create Models](#step-5-create-models)
  - [Step 6: Make Tests Pass - Repository Layer](#step-6-make-tests-pass---repository-layer)
  - [Step 7: Make Tests Pass - Service Layer](#step-7-make-tests-pass---service-layer)
  - [Step 8: Make Tests Pass - Handler Layer](#step-8-make-tests-pass---handler-layer)
  - [Step 9: Register Routes](#step-9-register-routes)
  - [Step 10: Refactor](#step-10-refactor)
  - [Step 11: Manual Testing](#step-11-manual-testing)
- [TDD Best Practices](#tdd-best-practices)
- [Common Patterns](#common-patterns)
- [Troubleshooting](#troubleshooting)

---

## Overview

### Test-Driven Development (TDD) Cycle

This project follows the **Red-Green-Refactor** cycle:

```
1. RED: Write a failing test
   ↓
2. GREEN: Write minimal code to make the test pass
   ↓
3. REFACTOR: Improve code while keeping tests passing
   ↓
4. Repeat
```

**Architecture Layers (tested bottom-up):**
```
Tests → Handler → Service → Repository → Database
         |           |           |
      HTTP Tests  Unit Tests  Integration Tests
```

**Key Principles:**
- Write tests BEFORE implementation
- Each layer has a single responsibility
- Dependencies point inward (handlers depend on services, services depend on repositories)
- Business logic is isolated from infrastructure
- All database queries are type-safe via SQLC
- Tests serve as living documentation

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

## TDD Cycle

### The Three Laws of TDD

1. **First Law**: You may not write production code until you have written a failing unit test
2. **Second Law**: You may not write more of a unit test than is sufficient to fail
3. **Third Law**: You may not write more production code than is sufficient to pass the currently failing test

### Our TDD Workflow

```
1. Write test for repository method (RED)
   ↓
2. Implement repository method (GREEN)
   ↓
3. Run tests - should pass
   ↓
4. Write test for service method (RED)
   ↓
5. Implement service method (GREEN)
   ↓
6. Run tests - should pass
   ↓
7. Write test for handler endpoint (RED)
   ↓
8. Implement handler (GREEN)
   ↓
9. Run all tests - should pass
   ↓
10. Refactor and improve code
```

---

## Step-by-Step Example: Adding Products Feature

We'll create a complete Products feature using TDD:
- Write tests first
- Database table with migrations
- CRUD operations (Create, Read, Update, Delete)
- Input validation
- Error handling
- All tests passing

### Step 1: Write Failing Tests First

**Before writing any implementation code, we start with tests!**

#### 1.1: Repository Tests

**File:** `apps/backend/internal/repository/product_test.go`

```go
package repository_test

import (
    "context"
    "testing"

    "github.com/google/uuid"
    "github.com/sriniously/go-boilerplate/internal/database/dbgen"
    "github.com/sriniously/go-boilerplate/internal/repository"
    "github.com/sriniously/go-boilerplate/internal/testing"
    "github.com/stretchr/testify/assert"
    "github.com/stretchr/testify/require"
)

func TestProductRepository_Create(t *testing.T) {
    // Setup test database
    ctx := context.Background()
    testDB := testing.NewTestDatabase(t)
    defer testDB.Close()

    queries := dbgen.New(testDB.Pool)
    repo := repository.NewProductRepository(testDB.Pool, queries)

    // Test data
    args := dbgen.CreateProductParams{
        Name:          "Test Product",
        Price:         29.99,
        StockQuantity: 100,
        Sku:           "TEST-001",
    }

    // Execute
    product, err := repo.Create(ctx, args)

    // Assertions
    require.NoError(t, err)
    assert.NotNil(t, product)
    assert.Equal(t, args.Name, product.Name)
    assert.Equal(t, args.Price, product.Price)
    assert.Equal(t, args.Sku, product.Sku)
    assert.NotEqual(t, uuid.Nil, product.ID)
}

func TestProductRepository_GetByID(t *testing.T) {
    ctx := context.Background()
    testDB := testing.NewTestDatabase(t)
    defer testDB.Close()

    queries := dbgen.New(testDB.Pool)
    repo := repository.NewProductRepository(testDB.Pool, queries)

    // Create a product first
    created, err := repo.Create(ctx, dbgen.CreateProductParams{
        Name:          "Test Product",
        Price:         29.99,
        StockQuantity: 100,
        Sku:           "TEST-002",
    })
    require.NoError(t, err)

    // Get the product
    product, err := repo.GetByID(ctx, created.ID)

    // Assertions
    require.NoError(t, err)
    assert.Equal(t, created.ID, product.ID)
    assert.Equal(t, "Test Product", product.Name)
}

func TestProductRepository_GetByID_NotFound(t *testing.T) {
    ctx := context.Background()
    testDB := testing.NewTestDatabase(t)
    defer testDB.Close()

    queries := dbgen.New(testDB.Pool)
    repo := repository.NewProductRepository(testDB.Pool, queries)

    // Try to get non-existent product
    product, err := repo.GetByID(ctx, uuid.New())

    // Assertions
    assert.Error(t, err)
    assert.Nil(t, product)
    assert.Contains(t, err.Error(), "not found")
}

func TestProductRepository_GetBySKU_Duplicate(t *testing.T) {
    ctx := context.Background()
    testDB := testing.NewTestDatabase(t)
    defer testDB.Close()

    queries := dbgen.New(testDB.Pool)
    repo := repository.NewProductRepository(testDB.Pool, queries)

    // Create first product
    _, err := repo.Create(ctx, dbgen.CreateProductParams{
        Name:  "Product 1",
        Price: 10.00,
        Sku:   "DUP-SKU",
    })
    require.NoError(t, err)

    // Try to create second product with same SKU
    _, err = repo.Create(ctx, dbgen.CreateProductParams{
        Name:  "Product 2",
        Price: 20.00,
        Sku:   "DUP-SKU", // Same SKU
    })

    // Should fail with unique constraint violation
    assert.Error(t, err)
}
```

#### 1.2: Service Tests

**File:** `apps/backend/internal/service/product_test.go`

```go
package service_test

import (
    "context"
    "testing"

    "github.com/sriniously/go-boilerplate/internal/model"
    "github.com/sriniously/go-boilerplate/internal/service"
    "github.com/sriniously/go-boilerplate/internal/testing"
    "github.com/stretchr/testify/assert"
    "github.com/stretchr/testify/require"
)

func TestProductService_Create(t *testing.T) {
    ctx := context.Background()
    testServer := testing.NewTestServerWithDB(t)
    defer testServer.Close()

    productService := service.NewProductService(testServer.Server, testServer.Repos.Product)

    // Test data
    req := &model.CreateProductRequest{
        Name:          "Test Product",
        Description:   "A test product",
        Price:         29.99,
        StockQuantity: 100,
        Category:      "Electronics",
        SKU:           "SVC-001",
    }

    // Execute
    product, err := productService.Create(ctx, req)

    // Assertions
    require.NoError(t, err)
    assert.NotNil(t, product)
    assert.Equal(t, req.Name, product.Name)
    assert.Equal(t, req.SKU, product.SKU)
    assert.Equal(t, req.Price, product.Price)
}

func TestProductService_Create_DuplicateSKU(t *testing.T) {
    ctx := context.Background()
    testServer := testing.NewTestServerWithDB(t)
    defer testServer.Close()

    productService := service.NewProductService(testServer.Server, testServer.Repos.Product)

    req := &model.CreateProductRequest{
        Name:  "Product 1",
        Price: 10.00,
        SKU:   "DUP-SVC-SKU",
    }

    // Create first product
    _, err := productService.Create(ctx, req)
    require.NoError(t, err)

    // Try to create second product with same SKU
    req.Name = "Product 2"
    req.Price = 20.00
    _, err = productService.Create(ctx, req)

    // Should fail with conflict error
    assert.Error(t, err)
    assert.Contains(t, err.Error(), "already exists")
}
```

#### 1.3: Handler Tests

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

func TestCreateProduct_Handler(t *testing.T) {
    srv := testing.NewTestServer(t)
    defer srv.Close()

    req := model.CreateProductRequest{
        Name:          "Test Product",
        Description:   "A test product",
        Price:         29.99,
        StockQuantity: 100,
        Category:      "Electronics",
        SKU:           "TEST-001",
    }

    body, _ := json.Marshal(req)

    w := httptest.NewRecorder()
    r := httptest.NewRequest(http.MethodPost, "/api/v1/products", bytes.NewBuffer(body))
    r.Header.Set("Content-Type", "application/json")

    srv.Echo.ServeHTTP(w, r)

    // Should return 201 Created
    assert.Equal(t, http.StatusCreated, w.Code)
    
    var response model.ProductResponse
    err := json.Unmarshal(w.Body.Bytes(), &response)
    assert.NoError(t, err)
    assert.Equal(t, req.Name, response.Name)
    assert.Equal(t, req.SKU, response.SKU)
}

func TestCreateProduct_Handler_ValidationFailed(t *testing.T) {
    srv := testing.NewTestServer(t)
    defer srv.Close()

    // Invalid request - missing required fields
    req := model.CreateProductRequest{
        Name: "",  // Required
        Price: -1, // Invalid
    }

    body, _ := json.Marshal(req)

    w := httptest.NewRecorder()
    r := httptest.NewRequest(http.MethodPost, "/api/v1/products", bytes.NewBuffer(body))
    r.Header.Set("Content-Type", "application/json")

    srv.Echo.ServeHTTP(w, r)

    // Should return 400 Bad Request
    assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestGetProduct_Handler(t *testing.T) {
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
```

**Run the tests (they should fail - RED phase):**
```bash
cd apps/backend
task test
```

Expected: All tests fail because we haven't implemented anything yet! ✅

---

### Step 2: Database Schema

Now that we have failing tests, let's create the schema to make them pass.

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

**Apply the schema:**
```bash
cd apps/backend
task db:apply -- DB_URL="postgres://postgres:password@localhost:5432/boilerplate?sslmode=disable"
```

---

### Step 3: SQL Queries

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

---

### Step 4: Generate Type-Safe Code

```bash
cd apps/backend
task sqlc:generate
```

This generates type-safe Go code in `internal/database/dbgen/`.

---

### Step 5: Create Models

**File:** `apps/backend/internal/model/product.go`

```go
package model

import "github.com/google/uuid"

type CreateProductRequest struct {
    Name          string  `json:"name" validate:"required,max=255"`
    Description   string  `json:"description" validate:"max=1000"`
    Price         float64 `json:"price" validate:"required,gt=0"`
    StockQuantity int     `json:"stock_quantity" validate:"required,gte=0"`
    Category      string  `json:"category" validate:"max=100"`
    SKU           string  `json:"sku" validate:"required,max=100"`
}

type UpdateProductRequest struct {
    Name          *string  `json:"name,omitempty" validate:"omitempty,max=255"`
    Description   *string  `json:"description,omitempty" validate:"omitempty,max=1000"`
    Price         *float64 `json:"price,omitempty" validate:"omitempty,gt=0"`
    StockQuantity *int     `json:"stock_quantity,omitempty" validate:"omitempty,gte=0"`
    Category      *string  `json:"category,omitempty" validate:"omitempty,max=100"`
    IsActive      *bool    `json:"is_active,omitempty"`
}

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

type ProductPathParams struct {
    ID string `param:"id" validate:"required,uuid"`
}
```

---

### Step 6: Make Tests Pass - Repository Layer

**File:** `apps/backend/internal/repository/product.go`

```go
package repository

import (
    "context"
    "database/sql"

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
            return nil, nil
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

**Register the repository:**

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
    
    repos.Product = NewProductRepository(repos.db, repos.Queries)
    
    return repos
}
```

**Run repository tests (should pass - GREEN phase):**
```bash
cd apps/backend
go test ./internal/repository -v
```

---

### Step 7: Make Tests Pass - Service Layer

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
    exists, err := s.repo.Exists(ctx, id)
    if err != nil {
        return nil, err
    }
    if !exists {
        return nil, errs.NewNotFoundError("product not found")
    }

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

**Register the service:**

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

**Run service tests (should pass - GREEN phase):**
```bash
cd apps/backend
go test ./internal/service -v
```

---

### Step 8: Make Tests Pass - Handler Layer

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

**Register the handler:**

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

### Step 9: Register Routes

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

**Run all tests (should pass - GREEN phase):**
```bash
cd apps/backend
task test
```

---

### Step 10: Refactor

Now that all tests pass, you can safely refactor:

1. **Extract common code** into helper functions
2. **Improve variable names** for clarity
3. **Optimize database queries** if needed
4. **Add more tests** for edge cases
5. **Run tests after each refactoring** to ensure nothing breaks

```bash
# Run tests continuously during refactoring
task test

# Run with coverage
task test:coverage
```

---

### Step 11: Manual Testing

1. **Apply database schema:**
```bash
cd apps/backend
task db:apply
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
```

---

## TDD Best Practices

### 1. **Write Tests First**
- Always write the test before the implementation
- Tests define the expected behavior
- Forces you to think about the API design

### 2. **Keep Tests Small and Focused**
- One assertion per test (when possible)
- Test one behavior at a time
- Use descriptive test names

### 3. **Test Behavior, Not Implementation**
- Test what the code does, not how it does it
- Avoid testing private methods directly
- Focus on public APIs

### 4. **Use the Test Pyramid**
```
        /\
       /  \  E2E Tests (few)
      /____\
     /      \
    /________\  Integration Tests (some)
   /          \
  /____________\  Unit Tests (many)
```

### 5. **Arrange-Act-Assert Pattern**
```go
func TestSomething(t *testing.T) {
    // Arrange - setup test data
    input := "test"
    
    // Act - call the function
    result := DoSomething(input)
    
    // Assert - verify the result
    assert.Equal(t, expected, result)
}
```

### 6. **Test Edge Cases**
- Empty inputs
- Nil values
- Boundary conditions
- Error scenarios
- Concurrent access

### 7. **Use Table-Driven Tests**
```go
func TestValidation(t *testing.T) {
    tests := []struct {
        name    string
        input   string
        wantErr bool
    }{
        {"valid", "test", false},
        {"empty", "", true},
        {"too long", strings.Repeat("a", 256), true},
    }
    
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            err := Validate(tt.input)
            if tt.wantErr {
                assert.Error(t, err)
            } else {
                assert.NoError(t, err)
            }
        })
    }
}
```

### 8. **Mock External Dependencies**
- Use interfaces for dependencies
- Create mock implementations for testing
- Use testcontainers for database tests

### 9. **Continuous Testing**
- Run tests frequently during development
- Use file watchers for automatic test runs
- Never commit failing tests

### 10. **Test Coverage Goals**
- Aim for 80%+ coverage
- Focus on critical business logic
- Don't chase 100% coverage blindly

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
1. ✅ All tests passing
2. ✅ Code reviewed
3. ✅ Refactoring complete
4. ✅ Documentation updated
5. ✅ Manual testing done
6. ✅ Deploy to staging
7. ✅ Monitor in production

---

## Quick Reference

### TDD Cycle Commands
```bash
# 1. Write failing test
# Create *_test.go file

# 2. Run tests (should fail)
task test

# 3. Write minimal code to pass
# Create implementation files

# 4. Run tests (should pass)
task test

# 5. Refactor
task test  # Keep running tests

# 6. Check coverage
task test:coverage
```

### File Structure for New Feature
```
internal/
├── database/
│   ├── schema/02_<feature>.sql
│   └── queries/<feature>.sql
├── model/
│   └── <feature>.go
├── repository/
│   ├── <feature>.go
│   └── <feature>_test.go      # Write first!
├── service/
│   ├── <feature>.go
│   └── <feature>_test.go      # Write second!
└── handler/
    ├── <feature>.go
    └── <feature>_test.go      # Write third!
```

### Complete TDD Workflow
```bash
# 1. Write repository tests
# 2. Implement repository
# 3. Run repository tests
go test ./internal/repository -v

# 4. Write service tests
# 5. Implement service
# 6. Run service tests
go test ./internal/service -v

# 7. Write handler tests
# 8. Implement handler
# 9. Run handler tests
go test ./internal/handler -v

# 10. Run all tests
task test

# 11. Check coverage
task test:coverage

# 12. Apply schema
task db:apply

# 13. Generate SQLC code
task sqlc:generate

# 14. Start server
task run
```

---

Happy TDD! 🚀
