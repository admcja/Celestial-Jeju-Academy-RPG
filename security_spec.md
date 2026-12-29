# Security Specification — Celestial Jeju Academy

## 1. Data Invariants
1. A `Character` document may never contain PII (`email`, `phone`, `address`).
2. Every `Character.room` must belong strictly to its declared `academyClass` (`SOLAR` -> SA01/SB01/SC01, `GLOOM` -> GA02/GB02/GC02, `FABBLE` -> FA03/FB03/FC03, `MIRELING` -> MA04/MB04/MC04).
3. On `create`, `ownerId` must match `request.auth.uid`, and `createdAt`/`updatedAt` must equal `request.time`.
4. On `update`, `ownerId` and `createdAt` are immutable, `updatedAt == request.time`, and only allowlisted fields via `affectedKeys().hasOnly(...)` may change.
5. Friday Extra (`itinerary.fridayExtra`) cannot repeat a course already booked for both Monday and Tuesday (`monday == tuesday == fridayExtra`).
6. All document IDs match `^[a-zA-Z0-9_-]+$` and length `<= 128`.
7. Admin privileges require `email_verified == true` for `aleatoriobr20@gmail.com` or an entry in `/admins/{uid}`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated character write** — `auth: null`, create `/characters/char_1` -> `PERMISSION_DENIED`.
2. **Owner spoofing** — User A creates `/characters/char_2` with `ownerId: "user_B"` -> `PERMISSION_DENIED`.
3. **Shadow field injection** — Create character with extra `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Class/Room mismatch** — Create `SOLAR` character assigned to `GB02` -> `PERMISSION_DENIED`.
5. **Client timestamp forgery** — Create character with hardcoded `createdAt` -> `PERMISSION_DENIED`.
6. **ID poisoning** — Create `/characters/` with 150-char or invalid ID `../evil` -> `PERMISSION_DENIED`.
7. **Unverified email admin spoof** — Email `aleatoriobr20@gmail.com` with `email_verified: false` updating `academyConfig` -> `PERMISSION_DENIED`.
8. **Cross-owner update** — User B attempts to update User A's character -> `PERMISSION_DENIED`.
9. **Immutable field tampering** — Owner attempts to change `ownerId` or `createdAt` on update -> `PERMISSION_DENIED`.
10. **Value poisoning** — Update `name` with 200-char string or non-string -> `PERMISSION_DENIED`.
11. **Triple itinerary exploit** — Save `monday: "ENCANTAPÉS"`, `tuesday: "ENCANTAPÉS"`, `fridayExtra: "ENCANTAPÉS"` -> `PERMISSION_DENIED`.
12. **Blanket private list leak** — User B queries private character belonging to User A -> `PERMISSION_DENIED`.
