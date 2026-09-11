# UStack Admin Panel Workspace

These are working copies of the admin dashboard and its related server files. The live application still uses the files under `src/` and `scripts/`; editing these copies does not change the running app.

## Main UI
- `admin.access.tsx` is the current dashboard UI for `/admin/access`.
- `admin.treasury.redirect.tsx` preserves the old `/admin/treasury` redirect.

## Related files
- `treasury-api.server.ts` supplies dashboard data and admin actions.
- `admin-auth.server.ts` handles password login and password changes.
- `account-recovery.server.ts` handles protected recovery requests.
- `auth.server.ts` signs admin sessions.
- `server.ts` registers API routes.
- `setup-db.ts` creates the required database tables.

## Returning changes
When you are finished, tell me which files you changed or copy the updated files back here. I can compare them with the originals, review them, and integrate the approved changes into the application.

Do not put real passwords, API keys, wallet IDs, or other secrets in this folder.
