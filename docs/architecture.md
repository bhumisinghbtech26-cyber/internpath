# Architecture

## Runtime

```mermaid
flowchart LR
  Student[Student browser] --> Frontend[React + Vite frontend]
  Frontend --> Local[Local storage fallback]
  Frontend --> Auth[Supabase Auth]
  Frontend --> RPC[search_internships RPC]
  Frontend --> Data[Supabase Postgres]
  RPC --> Data
  Data --> Vector[pgvector column]
```

The frontend can run without a Supabase project and then uses fictional sample listings plus browser-local profile and tracker state. When configured, it uses the Supabase publishable key. Row-level security scopes student-owned records to the authenticated user.

## Components

- `frontend/` contains the React application, presentation, search ranking helpers, browser-side Supabase client, and static assets.
- `database/` contains the initial schema migration and clearly marked demo seed.
- Supabase is the hosted backend boundary for this slice. There is no custom API server.
- `docker/` and `docker-compose.yml` build and serve the static frontend with Nginx.

## Boundaries and next slices

The database schema provides text search and a vector column, but the app does not generate embeddings. Listing ingestion, verified commute data, and the LLM chat agent are not implemented. Fit scores are estimates based on listing fields; they are not employer decisions or guarantees.

## Secrets

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are browser configuration. Never put a Supabase service-role key in the frontend, Docker build args, or any `VITE_*` variable.
