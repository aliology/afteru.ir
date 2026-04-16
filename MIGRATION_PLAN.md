# Afteru Migration Plan

## Goal

Migrate the current PHP chat application toward a more structured React + TypeScript frontend and Fastify + TypeScript backend without breaking:

- user accounts
- existing message access
- current encryption compatibility
- group chats
- uploads
- push notifications
- recent chat lists
- existing UI and interaction patterns
- the current host-compatible call flow

## Non-Negotiable Rules

1. No big-bang rewrite.
2. The current PHP app remains the source of truth until a replacement slice is proven.
3. Existing message formats must remain readable.
4. Current browser crypto must keep working for historical messages.
5. Calls stay on the current model. No TURN-dependent migration on this host.
6. UI parity is required before any user-facing route is switched.

## Current Reality

The current app already has production behavior and data that matter:

- PHP pages and APIs drive the live app.
- Browser encryption already exists in `assets/crypto.js`.
- Messages exist in at least two formats:
  - `server-v1`
  - `e2ee-v1`
- The server cannot safely re-encrypt `e2ee-v1` messages into a different protocol without client participation.
- User and message storage already contain compatibility logic and migration-sensitive behavior.

That means a full protocol replacement to Signal-style messaging is not a safe first step.

## Target Architecture

We will move toward this structure in phases:

- `frontend/`
  - React
  - TypeScript
  - Vite
- `backend/`
  - Node.js
  - Fastify
  - TypeScript
- `shared/`
  - shared contracts and domain types
- data layer
  - PostgreSQL for metadata and relational state
  - existing file storage preserved until replacements are proven

We are intentionally not enabling TURN-based realtime call migration in this plan because the current hosting environment does not support the needed deployment model.

## Compatibility Strategy

### Accounts

- Keep current login and session behavior working during migration.
- Introduce new services behind compatibility adapters.
- Do not invalidate existing accounts.

### Messages

- Preserve `server-v1` and `e2ee-v1` support.
- New frontend code must include a compatibility crypto layer before it can replace chat routes.
- No server-side conversion of `e2ee-v1` ciphertext is assumed.

### Chat List

- Preserve thread IDs, ordering, unread behavior, and visibility rules.
- Mirror existing recent-thread logic before any route cutover.

### Media

- Preserve current upload and retention behavior first.
- Only move media storage after compatibility tests exist.

### UI

- Recreate the current UI exactly in React before swapping routes.
- Visual parity beats architectural purity.

## Phase Plan

### Phase 1: Parallel Workspace

Introduce a parallel TypeScript workspace inside the repo:

- root workspace config
- `frontend/` React + Vite scaffold
- `backend/` Fastify scaffold
- `shared/` contracts package

This phase must not change production behavior.

### Phase 2: Shared Contracts

Define typed models for:

- users
- direct threads
- group threads
- messages
- attachments
- recent thread items
- auth/session payloads

These contracts must reflect current behavior, not idealized future behavior.

### Phase 3: Storage Abstraction

Move current PHP storage behavior behind explicit repository-style boundaries:

- users
- groups
- messages
- recent threads
- read state

This is required so PostgreSQL can be introduced safely.

### Phase 4: PostgreSQL Introduction

Add PostgreSQL as a parallel store for metadata first:

- users
- groups
- recent threads
- read state

Use dual-write and verified read parity before switching read paths.

### Phase 5: React Route-by-Route Migration

Port routes one at a time:

1. home / recent chat list
2. settings
3. login/register
4. chat view

The chat view is last because it has the highest compatibility risk.

### Phase 6: Backend Service Extraction

Move selected API behavior into Fastify while PHP remains the fallback:

- read-only endpoints first
- then low-risk mutations
- then chat send/fetch once parity is proven

### Phase 7: Optional Crypto Evolution

If we later move beyond the current crypto model:

- keep the existing decryptor for old messages
- migrate only new sessions/messages to any new protocol
- never assume seamless server-side conversion for existing `e2ee-v1`

## Cutover Rules

A route can only move when all are true:

- feature parity exists
- UI parity exists
- current data reads correctly
- decryption works for old and new messages
- no account migration is required from the user
- rollback path exists

## First Implementation Slice

The first safe implementation slice is:

1. add the parallel React/Fastify/TypeScript workspace
2. define shared domain contracts based on current behavior
3. keep runtime traffic entirely on the PHP app

That is what this repo change starts.
