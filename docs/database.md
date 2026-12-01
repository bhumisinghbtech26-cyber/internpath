# Database and API notes

## Schema

The initial migration creates `students`, `listings`, `city_traffic`, `college_rules`, `applications`, `work_logs`, `flags`, and `chat_messages`. Student-owned records use row-level security. Public listing reads include clearly labeled demo rows.

`listings.embedding` is a 384-dimensional pgvector column. The `search_internships` RPC combines full-text search with optional vector similarity and listing-fit signals. Without an embedding, it uses full-text relevance. The app does not generate embeddings yet.

## Apply the schema

1. Run `database/migrations/202612010001_init.sql` in the Supabase SQL editor.
2. Run `database/seed.sql` if you want the fictional sample listings.
3. Configure the publishable project URL and key in `frontend/.env.local`.

The seed is optional. It does not invent source URLs, application deadlines, traffic factors, or verification claims.

## Current API boundary

The browser uses Supabase Auth and the Supabase JS client directly. Database access is constrained by row-level security. Search is exposed as the SQL RPC `public.search_internships`; there is no standalone REST API or custom backend server in this version.
