# Backend boundary

InternPath does not currently include a custom API server. Supabase Auth, Postgres, row-level security, and the `search_internships` database function provide the backend services used by this first slice.

Do not put service-role credentials in the browser. Add a server-side service here only when a feature needs trusted secrets, scheduled ingestion, embedding generation, or an LLM/tool-calling integration.
