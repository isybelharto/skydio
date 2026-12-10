# Skydio ERP

Next.js ERP application. The initial source snapshot comes from the production release `erp-v2-sticky-tables-20261211-r1` on 11 December 2026.

## Local development

Use Node.js compatible with Next.js 16 and the dependency versions in `package-lock.json`.

```sh
npm ci
npm run dev
```

Configure environment variables through a local `.env` file or a server-managed environment file. Environment files and credentials are intentionally excluded from Git. Obtain environment configuration through the project's administrator; never commit production credentials.

## Production workflow

1. Make changes in a branch and review the diff.
2. Run checks appropriate to the affected features and a production build.
3. Deploy into a new release directory; do not build over the running release.
4. Activate the release only after validation. Retain the previous release for rollback.

The VPS serves the ERP through `skydio-erp.service` and Nginx. Git publication does not automatically deploy or restart production.

## Database and storage

The database is managed separately in Supabase. Uploaded files are stored separately in Cloudeka. They are not part of this repository. Existing database state must be preserved when deploying application code.

The Approver comment database activation was run manually in Supabase after the initial import. The original script is retained in `supabase/pending/approver_comments.sql` for reference; it is not an outstanding production action.

Dialogue audio is managed per scene and shot. See `docs/dialogues.md` for its tables, authorization model, MP3 takes and deployment requirements. EP01 production dialogue content is kept outside this public repository.

## Included and excluded files

Source code, lockfile, tests, schema scripts, fonts and their licenses, brand assets, and spreadsheet templates are included. Dependencies, build output, runtime storage, sessions, uploaded media, backups, and credentials are excluded by `.gitignore`.
