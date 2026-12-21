# Security Specification — Fleet Tyre Register

## 1. Data Invariants
1. Every document lives under `/users/{userId}` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. No PII (`email`, `phone`, `address`) is stored in Firestore. Google Auth profile details remain strictly client-side.
3. All single-document operations (`get`, `create`, `update`, `delete`) validate document IDs with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Child collections (`units`, `inventory`, `mounting`, `orders`) require `exists(/databases/$(database)/documents/users/$(userId))` on create to prevent orphaned records.
5. `ownerId`, `id`, and `createdAt` are immutable after creation.
6. `createdAt == request.time` on create and `updatedAt == request.time` on create and update.
7. Every `allow list` enforces `isOwner(userId) && resource.data.ownerId == request.auth.uid` (never delegating security to the client).
8. `FleetUnit.tyres` is a bounded map (`size() <= 16`) allowing only the 16 defined `TyrePositionKey` entries.
9. Unknown/shadow fields are rejected on create via `keys().hasAll(...) && keys().hasOnly(...)` and on update via `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Cross-user read/list**: User B lists `/users/{userA}/units`.
2. **Owner spoofing on create**: User A creates `/users/{userA}/units/VT-1` with `ownerId: userB`.
3. **Unverified email write**: User with `email_verified: false` attempts to create `/users/{uid}`.
4. **Shadow field injection**: User A creates `/users/{userA}/orders/ord-1` with extra key `isAdmin: true`.
5. **ID poisoning**: User A creates `/users/{userA}/units/` + 200-char string or spaces/slashes.
6. **Timestamp spoofing**: User A creates `/users/{userA}/inventory/inv-1` with client-provided `createdAt` instead of `request.time`.
7. **Immutable field hijack**: User A updates `/users/{userA}/mounting/mnt-1` changing `ownerId` or `createdAt`.
8. **Invalid category enum**: User A creates `/users/{userA}/units/VT-2` with `category: "Spaceship"`.
9. **Oversized string poisoning**: User A sets `unit.remark` to a 10,000-character string (`> 1000`).
10. **Shadow tyre position key**: User A writes `tyres: { BOGUS_POS: {} }` (not in 16 allowed position keys).
11. **Invalid actionType enum**: User A creates `/users/{userA}/mounting/mnt-2` with `actionType: "Delete"`.
12. **Orphaned child write**: User A creates `/users/{userA}/units/VT-3` before `/users/{userA}` workspace doc exists.
