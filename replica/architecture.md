# Architecture: Bocado (a personal rebuild of FatSecret's core features)

## Stack

| layer | choice | why |
| --- | --- | --- |
| web | Vite + React 18 + TypeScript | fast build, static output, runs anywhere |
| PWA | vite-plugin-pwa (Workbox) | install to home screen, offline shell |
| local data | IndexedDB via Dexie | offline-first: the app works with no account and no network |
| styling | plain CSS with custom-property tokens | small, no build plugin, tokens from replica-design |
| barcode | `barcode-detector` ponyfill (native BarcodeDetector when present, ZXing WASM otherwise) | works on Android Chrome, iOS Safari and desktop |
| food data | Open Food Facts (search-a-licious + product API), built-in basic foods, custom foods | free, open (ODbL), no key |
| sync + auth | Supabase free tier: email + password auth, one Postgres table with RLS | same account on phone and PC; free; optional |
| charts | hand-written SVG | two simple charts do not need a library |
| hosting | GitHub Pages (HTTPS, needed for the camera) | free |
| payments, email, jobs | none | personal app |

## Schema

Local (Dexie): `foods`, `recipes`, `meals`, `diary`, `weights`, `profile`,
`meta`. Every record: `id` (uuid), `updatedAt` (ms), `deleted` (0/1),
`dirty` (0/1, needs push).

Remote: one generic table. Tables: 1. Access rules: RLS (owner only).

```sql
-- see replica/schema.sql
create table public.records (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind      text not null check (kind in ('food','recipe','meal','diary','weight','profile')),
  id        text not null,
  data      jsonb not null,
  deleted   boolean not null default false,
  updated_at bigint not null,                       -- client ms, last write wins
  server_at timestamptz not null default now(),     -- set by trigger, pull cursor
  primary key (user_id, kind, id)
);
create index on public.records (user_id, server_at);
```

## API

No server code. The client talks to:

| method path | does | who | flow |
| --- | --- | --- | --- |
| GET search.openfoodfacts.org/search | food search | anyone | F01 |
| GET world.openfoodfacts.org/cgi/search.pl | fallback search | anyone | F01 |
| GET world.openfoodfacts.org/api/v2/product/{code} | barcode lookup | anyone | F02 |
| Supabase auth signUp / signInWithPassword | account | owner | F08 |
| Supabase `records` upsert (dirty rows) | push | owner (RLS) | F08 |
| Supabase `records` select where server_at > cursor | pull | owner (RLS) | F08 |

Open Food Facts search is rate limited (about 10 searches per minute): search
runs on submit or after a 600 ms pause, never per keystroke.

## The parts that bite

- dates: diary days are local `YYYY-MM-DD` strings, never UTC timestamps, so a
  late dinner never lands on tomorrow.
- sync conflicts: last write wins per record by `updated_at`; deletes are
  tombstones (`deleted = true`) so they propagate.
- pull cursor: `server_at` comes from the server clock (trigger), so a phone
  with a wrong clock cannot skip records.
- history: diary entries copy the food's nutrition, so editing a food never
  rewrites past days.
- camera: needs HTTPS; `localhost` works for development.
- OFF data quality: missing kcal is computed from macros (4/4/9) or flagged.

## Build order

1. Vertical slice: S01 today, S02 search (built-in + OFF), S03 portion, add to diary.
2. Must-haves: S04 barcode, S05 custom food, S10 goals, recent foods, edit/delete, day switcher.
3. Should-haves: S09 weight + charts, S06/S07 recipes, S08 saved meals, copy from yesterday, PWA.
4. Sync: S11 account, Supabase push/pull, export/import JSON backup.
