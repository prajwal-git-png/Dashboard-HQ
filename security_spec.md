# Security Specification — Launchdeck

## Data Invariants
1. Every project document under `/users/{userId}/projects/{projectId}` is strictly private to the verified owner whose `request.auth.uid` equals both the `{userId}` path segment and `data.ownerId`.
2. `ownerId` and `createdAt` are immutable after document creation.
3. All URL fields (`url`, `repoUrl`) must use `http://` or `https://` schemes (or empty string for optional `repoUrl`). `thumbnailUrl` allows only `http://`, `https://`, `/src/assets/...`, or empty string — never `javascript:` or `data:`.
4. All string and numeric fields enforce strict type and boundary limits matching `firebase-blueprint.json`.
5. No shadow/ghost fields are permitted on create (`hasOnly`) or update (`affectedKeys().hasOnly()`).
6. Timestamps (`createdAt`, `updatedAt`) are strictly enforced against `request.time`.
7. Workspace meta document (`/users/{userId}/meta/workspace`) stores no PII and only accepts `ownerId`, `hasSeeded`, `createdAt`, `updatedAt`.

## Dirty Dozen Adversarial Payloads
1. **Cross-user read**: Authenticated user B reads `/users/userA/projects/proj1` -> `PERMISSION_DENIED`.
2. **Cross-user list**: Authenticated user B queries `/users/userA/projects` -> `PERMISSION_DENIED`.
3. **Owner spoofing on create**: User A creates `/users/userA/projects/p1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Unverified email write**: User A with `email_verified: false` creates a project -> `PERMISSION_DENIED`.
5. **Shadow field on create**: User A includes `isAdmin: true` in a new project doc -> `PERMISSION_DENIED`.
6. **Shadow field on update**: User A sends `affectedKeys` containing `ownerId` or `extraFlag` -> `PERMISSION_DENIED`.
7. **XSS URL scheme**: User A sets `url: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
8. **Invalid thumbnail scheme**: User A sets `thumbnailUrl: "data:text/html,<script>"` -> `PERMISSION_DENIED`.
9. **ID poisoning**: User A writes to `/users/userA/projects/invalid!id$` or >128 char ID -> `PERMISSION_DENIED`.
10. **Forged timestamp**: User A sets `createdAt` to a client past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Value poisoning on status**: User A updates `lastHttpCode` to `99999` or `"200"` (string) -> `PERMISSION_DENIED`.
12. **Invalid metaId**: User A attempts to create `/users/userA/meta/arbitrary` instead of `workspace` -> `PERMISSION_DENIED`.
