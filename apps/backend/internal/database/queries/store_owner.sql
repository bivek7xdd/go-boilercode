-- name: CreateStoreOwner :one
INSERT INTO store_owners (
    id, email
) VALUES (
    $1, $2
)
RETURNING *;

-- name: GetStoreOwnerByEmail :one
SELECT * FROM store_owners
WHERE email = $1 LIMIT 1;
