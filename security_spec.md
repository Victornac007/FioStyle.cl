# Security Specification — FioStyle.cl (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is strictly denied (`allow read, write: if false`).
2. **Admin Bootstrap & Email Verification**: Admin privileges require `request.auth.token.email_verified == true` AND either `request.auth.token.email` in `['ostosjesus8@gmail.com', 'gutierrezfiorela654@gmail.com', 'victornac38@gmail.com', 'carmenvherrera01@gmail.com']` or an authoritative document in `/admins/{uid}`.
3. **No Self-Assigned Roles or Points**: A newly created `/users/{userId}` document must have `uid == request.auth.uid`, `role == 'customer'`, and `points == 50`. Customers updating their profile can only modify `displayName`, `phone`, `preferredMetroStation`, and `updatedAt`.
4. **PII Isolation**: `/users/{userId}` and `/orders/{orderId}` contain PII (email, phone, name) and are strictly readable only by the document owner (`userId == request.auth.uid`) or `isAdmin()`. No blanket `isSignedIn()` list queries exist.
5. **Confidential Business Data**: `/product_costs/{productId}` and `/finances/{entryId}` are accessible exclusively by `isAdmin()`.
6. **Temporal & Structural Integrity**: All `create` operations enforce `createdAt == request.time` and `updatedAt == request.time`; all `update` operations enforce `updatedAt == request.time` and preserve immutable `createdAt`, `uid`/`userId`.
7. **Strict Payload Boundaries**: Every string field enforces `.size()` limits, every array enforces `.size()` bounds and first-element type validation, and every document ID enforces `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Role Escalation on Registration**: Customer creates `/users/uid_1` with `{ "role": "admin", "points": 99999 }`.
2. **Shadow Field Injection (Ghost Field)**: Customer updates `/users/uid_1` adding `{ "isVerifiedAdmin": true }`.
3. **Points Self-Inflation**: Customer updates `/users/uid_1` changing `{ "points": 5000 }`.
4. **Unverified Admin Email Spoof**: User with `email: "carmenvherrera01@gmail.com"` and `email_verified: false` attempts to create `/products/p1`.
5. **PII Blanket Read**: Customer `uid_2` attempts `get` on `/users/uid_1` or `list` on `/orders` without owning the docs.
6. **Confidential Finance Scrape**: Customer `uid_1` attempts `list` on `/finances` or `get` on `/product_costs/p1`.
7. **ID Poisoning**: Admin attempts `create` on `/products/../../evil$id` or a 200-char ID.
8. **Order Identity Spoofing**: Customer `uid_1` creates `/orders/ord_1` with `{ "userId": "uid_2" }`.
9. **Order State Shortcutting**: Customer `uid_1` creates `/orders/ord_1` with `{ "status": "entregado" }` or updates their own order to `{ "status": "confirmado" }`.
10. **Terminal State Mutation**: Non-admin attempts to mutate a `cancelado` or `entregado` order.
11. **Timestamp Forgery**: Authenticated user creates `/orders/ord_1` with backdated client `createdAt`.
12. **Array / Image Payload Overflow**: Write to `/products/p1` with `images` array length 10 or non-string first element `[123]`.
