# Beerly Web

Beerly Web is the React/Next.js browser version of Beerly. It includes account creation and sign-in, a searchable Copenhagen bar map, bar and beer reviews, and profile settings.

## Run locally

The NestJS backend uses port `3000` by default. Start it, then start Beerly Web on port `3001`:

```bash
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). Next.js forwards `/api/*` requests to `http://localhost:3000/*`, so the browser does not need cross-origin API access.

If the backend is hosted elsewhere, set `BEERLY_API_URL` to its origin before starting Next.js:

```bash
BEERLY_API_URL=https://your-api.example.com npm run dev
```

The map uses OpenStreetMap tiles. Adding a bar looks up its address with OpenStreetMap's Nominatim service.

Nearby bar and pub pins are loaded from Geoapify Places. Set `NEXT_PUBLIC_GEOAPIFY_TOKEN` before starting or building the app to enable them; restrict the public key to your web domains in Geoapify. Without the key, Beerly bars, prices, search, and location controls continue to work, but external nearby-place pins are disabled.

Both review forms let users choose a bar or add a missing one. Users can add existing catalog beers and serving sizes to bars they created; creating new beer or serving catalog entries remains an admin task.
