# BI + Accounting Control App - Data Models

## Overview

Core collections designed for lightweight daily operations, approvals, and reconciliation.

---

## 1. `businesses`

Represents each business unit tracked in the system.

| Field | Type | Notes |
|------|------|------|
| `id` | `string` (auto-generated) | Primary key |
| `name` | `string` | Business display name |
| `type` | `enum: restaurant, supermarket` | Determines category context |

Indexes: `type`

```json
{
  "id": "biz_001",
  "name": "Al-Noor Supermarket",
  "type": "supermarket"
}
```

---

## 2. `transactions`

Core financial record. Every sale or expense is stored here.

| Field | Type | Notes |
|------|------|------|
| `id` | `string` (auto-generated) | Primary key |
| `type` | `enum: sale, expense` | Transaction direction |
| `amount` | `number` (decimal) | Positive value; sign derived from type |
| `category` | `string` | Example: Dine-in Sales, Utilities |
| `business_id` | `string` (FK -> businesses) | Business owner of record |
| `date` | `date` (ISO 8601) | Business date |
| `note` | `string` (nullable) | Optional annotation |
| `status` | `enum: pending, approved, rejected` | Approval state |
| `created_by` | `string` (FK -> users) | User who logged this record |
| `created_at` | `timestamp` | System-generated creation time |
| `payment_methods` | `object` (optional) | POS split: `cash`, `upi`, `card` |
| `reconciliation` | `object` (optional) | POS check metadata: `total_sales`, `method_sum`, `difference`, `is_matched`, `validated_at` |

Indexes:
- `business_id + date`
- `status`
- `type + date`

```json
{
  "id": "txn_4821",
  "type": "sale",
  "amount": 42500,
  "category": "Dine-in Sales",
  "business_id": "biz_001",
  "date": "2026-04-08",
  "note": "POS Extraction (Cash: 8000, UPI: 23000, Card: 11500)",
  "payment_methods": {
    "cash": 8000,
    "upi": 23000,
    "card": 11500
  },
  "reconciliation": {
    "total_sales": 42500,
    "method_sum": 42500,
    "difference": 0,
    "is_matched": true,
    "validated_at": "2026-04-08T07:15:00Z"
  },
  "status": "pending",
  "created_by": "usr_09",
  "created_at": "2026-04-08T07:15:00Z"
}
```

---

## 3. `users`

Internal users who log and approve transactions.

| Field | Type | Notes |
|------|------|------|
| `id` | `string` (auto-generated) | Primary key |
| `name` | `string` | Display name |
| `role` | `enum: admin, staff` | Controls access and actions |

Access rules:

| Action | `staff` | `admin` |
|------|------|------|
| Log a transaction | Yes | Yes |
| View all businesses | Yes | Yes |
| Approve transactions | No | Yes |
| Manage users | No | Yes |

```json
{
  "id": "usr_09",
  "name": "Sara Khan",
  "role": "staff"
}
```

---

## 4. `payment_reconciliations`

Reconciliation log generated from POS upload payment validation.

| Field | Type | Notes |
|------|------|------|
| `id` | `string` | Primary key |
| `transaction_id` | `string` (FK -> transactions) | Related sale transaction |
| `business_id` | `string` (FK -> businesses) | Business location |
| `date` | `date` | Reconciliation date |
| `total_sales` | `number` | Declared total |
| `cash` | `number` | Cash amount |
| `upi` | `number` | UPI amount |
| `card` | `number` | Card amount |
| `method_sum` | `number` | `cash + upi + card` |
| `difference` | `number` | `total_sales - method_sum` |
| `is_matched` | `boolean` | True when within tolerance |
| `created_at` | `timestamp` | Creation timestamp |

```json
{
  "id": "recon_k8x1q",
  "transaction_id": "txn_4821",
  "business_id": "biz_001",
  "date": "2026-04-08",
  "total_sales": 42500,
  "cash": 8000,
  "upi": 23000,
  "card": 11500,
  "method_sum": 42500,
  "difference": 0,
  "is_matched": true,
  "created_at": "2026-04-08T07:15:01Z"
}
```

---

## Relationships

```mermaid
erDiagram
    businesses {
        string id PK
        string name
        string type
    }

    transactions {
        string id PK
        string type
        number amount
        string category
        string business_id FK
        date date
        string note
        string status
        string created_by FK
        timestamp created_at
    }

    users {
        string id PK
        string name
        string role
    }

    payment_reconciliations {
        string id PK
        string transaction_id FK
        string business_id FK
        date date
        number total_sales
        number cash
        number upi
        number card
        number method_sum
        number difference
        boolean is_matched
        timestamp created_at
    }

    businesses ||--o{ transactions : "has many"
    users ||--o{ transactions : "created_by"
    transactions ||--o| payment_reconciliations : "reconciles"
```

---

## Notes

- `amount` is stored as positive; `type` provides direction.
- POS reconciliation enforces payment-method totals before save.
- `date` is business date; `created_at` is system timestamp.
