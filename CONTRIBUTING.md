# Contributing

## Local setup

```powershell
cd frontend
npm ci
npm run dev
```

Use fictional demo data unless a listing has a verified source. Never add Supabase service-role credentials or private student data to the repository.

## Before opening a pull request

- Run `npm run build` from `frontend/` and include the result in the pull request description.
- Describe the user-visible change and any database migration.
- Keep database migrations additive when possible and explain any required Supabase dashboard steps.
- Update the README or `docs/` when setup, architecture, schema, or supported behavior changes.
- Keep sample listings clearly marked and do not present them as real opportunities.
