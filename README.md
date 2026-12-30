# Beerly Web

Beerly Web is the administrator frontend for managing Beerly catalog and bar data. It uses the same NestJS backend as the Beerly user app and requires an administrator account.

## Run locally

The NestJS backend uses port `3000` by default. Start it, then start Beerly Web on port `3001`:

```bash
cd beerly-web
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). Next.js forwards `/api/*` requests to `http://localhost:3000/*`, so the browser does not need cross-origin API access.

If the backend is hosted elsewhere, set `BEERLY_API_URL` to its origin before starting Next.js:

```bash
BEERLY_API_URL=https://your-api.example.com npm run dev
```

The admin home is organized into Beer data and Bar data. Changes are staged in the selected table and are sent to the backend only when **Save changes** is clicked.

Catalog records support add/edit/delete. Deletes are rejected when a record is still referenced by beers, bar offerings, or bars. Bars created by users cannot be edited or deleted by admins. New bar creation saves its core details; atmosphere and characteristic associations can be assigned after creation.
