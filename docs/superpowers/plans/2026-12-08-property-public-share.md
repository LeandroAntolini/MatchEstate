# Link público de imóvel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create revocable, expiring public property links that show only the approved property summary and temporary photo URLs.

**Architecture:** Store a hash of a random bearer token in a private RLS-protected table. An authenticated Edge Function validates edit permission and creates shares; the creator lists and revokes links through the table's RLS policies; an unauthenticated Edge Function resolves the token and signs private photos. React Router exposes a public page, while property details provide create, copy, revoke, and WhatsApp-draft actions.

**Tech Stack:** React, React Router, Supabase JS, Supabase Edge Functions (`@supabase/server`), PostgreSQL RLS, Supabase Storage signed URLs.

**Spec:** `docs/superpowers/specs/2026-12-08-property-public-share.md`

## Global Constraints

- Share only status `Disponível` properties; a status change disables resolution.
- Public fields are limited to title, purpose, type, price, city, neighborhood, bedrooms, suites, parking, area, features, and signed gallery photos.
- Never return exact address, unit, coordinates, client data, builder materials, raw record IDs, or token hashes.
- Store only SHA-256 token hashes; token entropy is 256 bits.
- Default expiry is 30 days; generated photo URLs expire after one hour.
- The property-media bucket and CRM tables remain private; no production migration or function deployment.

## Review Focus

- Anonymous direct table/storage access: prove no read grant exists.
- Invalid, expired, revoked, or unavailable property token: return generic 404.
- Create is restricted to users with edit access; revocation is restricted to the share creator.
- Property changes after share creation: only return current safe fields when status remains Disponível.
- Photos missing, malformed, or from another property path: omit them; never sign an unrelated path.

## File Map

- `supabase/migrations/<generated>_property_public_shares.sql`: share table, private RLS, grants, indexes.
- `supabase/tests/property-public-share-smoke.sql`: grants and RLS smoke coverage.
- `supabase/functions/_shared/property-share.js`: token/hash and safe-field helpers.
- `supabase/functions/create-property-share/index.ts`: authenticated create/list/revoke.
- `supabase/functions/resolve-property-share/index.ts`: public token resolution and signed photos.
- `supabase/functions/*/deno.json`: pinned function imports.
- `supabase/config.toml`: turn off gateway JWT only for public resolver; wrapper validates its own public mode.
- `src/pages/PublicPropertyShare.tsx`: public summary/gallery.
- `src/pages/ImovelDetalhes.tsx`: authenticated share controls.
- `src/App.tsx`: public route outside ProtectedRoute.
- `docs/superpowers/specs/2026-12-08-property-public-share.md`: approved public surface.

### Task 1: Private share storage

**Files:**
- Create: generated migration for `property_public_shares`
- Create: `supabase/tests/property-public-share-smoke.sql`

**Interfaces:**
- Produces columns `id, property_id, created_by, token_hash, created_at, expires_at, revoked_at`.
- Browser may select safe share metadata and update only `revoked_at`; inserts/deletes are unavailable to browser roles.
- Only the service role may insert after the authenticated Edge Function validates the property.

- [ ] Add SQL smoke checks for no anon table privilege, creator-only metadata visibility, and revocation-only update permission.
- [ ] Run checks against a local Supabase DB or report the exact missing local dependency.
- [ ] Create table, hash check, property/creator foreign keys, property/creator indexes; multiple independent active links are allowed, RLS policies, and least-privilege grants.
- [ ] Re-run checks and verify migration diff contains no public property/storage access.

### Task 2: Edge Function contract

**Files:**
- Create: `supabase/functions/_shared/property-share.js`
- Modify: generated function directories for create and resolve
- Modify: `supabase/config.toml`
- Test: shared helper and function authorization behavior

**Interfaces:**
- `create-property-share`: authenticated JSON action; returns share metadata and raw token once on create.
- `resolve-property-share`: anonymous JSON input `{ token }`; returns the safe property shape and signed images.
- No function logs the token or signed URL.

- [ ] Write helper tests for 256-bit token format, SHA-256 hash format, and safe response projection.
- [ ] Verify helper tests fail before implementation, then pass.
- [ ] Implement creation using user claims, RLS-scoped property validation, and service-role insert limited to the verified user/property.
- [ ] Implement resolver with generic 404 responses, status/expiry/revocation checks, property-path validation, 1-hour signed URLs, and `Cache-Control: no-store`.
- [ ] Set `verify_jwt = false` only for the resolver; use `withSupabase({ auth: 'user' })` for the create function.
- [ ] Run `supabase functions serve` checks if local containers are available; otherwise rely on static checks and hosted Preview compile, documenting the limitation.

### Task 3: Public page and broker controls

**Files:**
- Create: `src/pages/PublicPropertyShare.tsx`
- Modify: `src/App.tsx`
- Modify: `src/pages/ImovelDetalhes.tsx`

**Interfaces:**
- Public route: `/imovel-compartilhado/:token`, outside `ProtectedRoute`.
- Page consumes resolver response only; it does not query public tables or Storage.
- Property details call the authenticated function and list metadata under RLS.

- [ ] Create a public route with loading, unavailable-link, gallery, and property-summary states.
- [ ] Add owner actions to create, copy, and revoke separate revocable links; show expiry date.
- [ ] Open WhatsApp with the title and public link in a draft; never send automatically.
- [ ] Confirm the UI omits street, number, unit, coordinates, builder links, and client data.

### Task 4: Final validation

**Files:**
- All task files above

- [ ] Run `npm test` and `npm run build` from a complete checkout if available.
- [ ] Check Vercel Preview build and inspect changed screens; do not deploy production.
- [ ] Verify the Supabase migration and Edge Functions remain branch-only.
- [ ] Review all branch diffs against the spec and record any test blocked by missing Preview configuration.
- [ ] Mark tasks complete only after the evidence above is recorded.
