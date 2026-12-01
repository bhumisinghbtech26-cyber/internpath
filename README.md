# InternPath

InternPath is an internship search workspace for college students. It ranks listings by beginner fit, helps students compare listed skills, and keeps a profile and application tracker together.

## Quick start

```powershell
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. Without Supabase credentials, the app uses 12 fictional demo listings. Every demo record is marked as sample data; none are represented as open or verified internships.

## Repository layout

```text
frontend/      React, Vite, GSAP, and browser-side Supabase client
database/      Supabase schema migrations and sample seed
backend/       Notes on the current Supabase-hosted backend boundary
docs/          Architecture and database/API notes
tests/         Test-suite status and future test organization
docker/        Nginx configuration for the static frontend image
.github/       Build workflow, issue forms, and pull request template
```

## Connect Supabase

1. Create a Supabase project.
2. Apply `database/migrations/202612010001_init.sql` in the Supabase SQL editor.
3. Run `database/seed.sql` to add the clearly marked demo records.
4. Copy `frontend/.env.example` to `frontend/.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project API settings.
5. Restart Vite from `frontend/`.

Only a publishable/anon key belongs in the browser. Keep a service-role key on a server and out of every `VITE_*` variable. Profile, college rules, tracker, work logs, flags, and chat history are protected by row-level security. Email sign-in links use Supabase Auth.

## Architecture and current scope

- Search uses text relevance and beginner-fit ranking. The database also defines a hybrid search RPC and a 384-dimensional pgvector column.
- This slice does not generate embeddings or call an LLM. With no query embedding, database search uses full-text relevance.
- Commute estimates stay unavailable until verified listing locations, student origins, and traffic factors are configured.
- Saved applications and profile edits work locally before account setup. Supabase sync is available after sign-in.
- Listing ingestion, embedding jobs, commute estimates, and the tool-calling chat agent are future work. No fake employer, deadline, source URL, traffic value, or verification claim is seeded.
- There is not yet a separate application server. The browser talks to Supabase using the publishable key; see [Architecture](docs/architecture.md) and [Database/API notes](docs/database.md).

## Development checks

The GitHub Actions workflow runs the TypeScript check and production build with `npm run build` in `frontend/`. A behavioral test suite has not been added yet; see `tests/README.md`.

## Docker

From the repository root, copy the example variables to `.env` if you want the container to use Supabase, then run:

```powershell
docker compose up --build
```

The app is served at `http://localhost:8080`. Without the two publishable Supabase values it runs in demo mode.

## Frontend and motion skills

The Taste and GSAP skills are agent guidance rather than UI components. The app uses their guidance in its design and in the sequenced entrance, listing transitions, fit-detail transitions, and animated score ring. `skills-lock.json` records the source repositories and revisions used during development. The skill instruction files are not required at runtime.

## License

This project is licensed under the [MIT License](LICENSE).
