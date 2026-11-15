# OVERTUNED

Website and admin panel source for OVERTUNED performance services.

## Project contents

- `web/` — public website, admin interface, styles, scripts, and hero image
- `worker/handler.template.js` — Cloudflare Worker request handlers and API
- `drizzle/` — D1 database migrations
- `scripts/` — local build and artifact validation scripts

## Build

Requires Node.js. From the repository root, run:

```sh
node scripts/build.mjs
```

This generates `worker/index.js` from the template and website assets. Generated output, deployment-specific Site settings, and runtime secrets are intentionally not committed.

The admin API checks the authenticated user against the runtime `ADMIN_USER_ID` setting. Configure that value in the deployment environment; do not put credentials in this repository.
