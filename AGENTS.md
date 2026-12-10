# SKYDIO ERP V2.0

- Continue the existing Next.js, React, shadcn/ui, Tailwind and Supabase application in this repository. Check the branch, HEAD and working tree before edits. Preserve existing accounts, business data, legacy entry points and untracked work.
- Centralize authentication for the eight ERP modules. Enforce module and project permissions on the server. HR manages personnel records. Only the superuser provisions PM credentials. Website administration has its own access scope.
- Exercise authentication locally with injected transports, synthetic tokens and isolated storage. Store hashed session identifiers and encrypted provider tokens. Check revocation, expiry and revisions. Keep the in-memory adapter limited to local development and tests.
- Obtain explicit authorization before accessing production, live databases or credentials, changing infrastructure, installing dependencies, deploying, committing, merging or pushing. Avoid new demo routes and demo application data.
- Run targeted checks for the changed features and any directly affected shared paths. Run broader suites when requested or when a change affects the broader system. Report the relevant checks, results, changed files and unverified behavior at each checkpoint.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
