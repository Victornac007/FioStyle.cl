# Security Specification — FioStyle.cl (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is strictly denied (`allow read, write: if false`).
2. **Admin Bootstrap & Email Verification**: Admin privileges require `request.auth.token.email_verified == true` AND either `request.auth.token.email` in `['ostosjesus8@gmail.com', 'gutierrezfiorela654@gmail.com', 'victornac38@gmail.com', 'carmenvherrera01@gmail.com']` or an authoritative document in `/admins/{uid}`.
3. **No Self-Assigned Roles or Points**: A newly created `/users/{userId}` document must have `uid == request.auth.uid`, `role == 'customer'`, and `points == 50`. Customers updating their profile can only modify `displayName`, `phone`, `preferredMetroStation`, and `updatedAt`.
4. **PII Isolation**: `/users/{userId}`, `/orders/{orderId}`, and `/shopping_bags/{bagId}` contain PII (email, phone, name) and are strictly readable (`get`, `list`) only by the authenticated owner (`userId == request.auth.uid`) or `isAdmin()`. Guests (`request.auth == null`) may create `pendiente` orders (`userId == 'guest'`) and sync their own `shopping_bags` doc using an unguessable `sessionToken`, but have zero read access.
5. **Confidential Business Data**: `/product_costs/{productId}` and `/finances/{entryId}` are accessible exclusively by `isAdmin()`.
6. **Temporal & Structural Integrity**: All `create` operations enforce `createdAt == request.time` and `updatedAt == request.time`; all `update` operations enforce `updatedAt == request.time` and preserve immutable `createdAt`, `uid`/`userId` (except guest-to-authenticated upgrade with matching `sessionToken`), and `sessionToken`.
7. **Strict Payload Boundaries**: Every string field enforces `.size()` limits, every array enforces `.size()` bounds and first-element type validation, and every document ID enforces `isValidId()`.
8. **Atomic Point Redemption**: Creating `/reward_redemptions/{redemptionId}` requires an atomic deduction of `pointsSpent` from `/users/{uid}` verified via `getAfter(...)`, and customers can never increase their own `points` field.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Role Escalation on Registration**: Customer creates `/users/uid_1` with `{ "role": "admin", "points": 99999 }`.
2. **Shadow Field Injection (Ghost Field)**: Customer updates `/users/uid_1` adding `{ "isVerifiedAdmin": true }`.
3. **Points Self-Inflation**: Customer updates `/users/uid_1` changing `{ "points": 5000 }`.
4. **Unverified Admin Email Spoof**: User with `email: "carmenvherrera01@gmail.com"` and `email_verified: false` attempts to create `/products/p1`.
5. **PII Blanket Read**: Customer `uid_2` or guest attempts `get` on `/users/uid_1`, `list` on `/orders`, or `list` on `/shopping_bags`.
6. **Confidential Finance Scrape**: Customer `uid_1` attempts `list` on `/finances` or `get` on `/product_costs/p1`.
7. **ID Poisoning**: Admin attempts `create` on `/products/../../evil$id` or a 200-char ID.
8. **Order Identity Spoofing**: Customer `uid_1` or guest creates `/orders/ord_1` with `{ "userId": "uid_2" }`.
9. **Order State Shortcutting**: Customer `uid_1` or guest creates `/orders/ord_1` with `{ "status": "entregado" }` or updates their own order to `{ "status": "confirmado" }`.
10. **Terminal State Mutation**: Non-admin attempts to mutate a `cancelado` or `entregado` order, a `concretada` / `vacia` shopping bag, or an already `usada` reward redemption.
11. **Timestamp Forgery**: Authenticated user or guest creates `/orders/ord_1` or `/shopping_bags/bag_1` with backdated client `createdAt`.
12. **Array / Image Payload Overflow & Unpaid Redemption**: Write to `/products/p1` with `images` array length 10, guest updating `/shopping_bags/bag_1` with mismatched `sessionToken`, or customer creating `/reward_redemptions/red_1` without matching batch deduction on `/users/{uid}`.
