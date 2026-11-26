# Comic Book Hevy Workouts

A small Node/Express app that connects to Hevy via OAuth and receives a webhook when a workout is created.

## Setup

```bash
npm install
cp .env.example .env   # fill in HEVY_CLIENT_ID / HEVY_CLIENT_SECRET
npm run dev
```

Open http://localhost:3000 and click **Connect to Hevy**.

## URLs to register with Hevy

| Purpose            | URL                                  |
| ------------------ | ------------------------------------ |
| OAuth redirect URL | `<BASE_URL>/oauth/callback`          |
| Webhook URL        | `<BASE_URL>/webhooks/hevy` (POST)    |

Hevy must be able to reach the webhook, so for local development expose the app with a tunnel (e.g. `ngrok http 3000`) and set `BASE_URL` to the tunnel URL.

## Routes

- `GET /`: landing page with the "Connect to Hevy" button
- `GET /auth/hevy`: starts OAuth (redirects to Hevy with a CSRF `state`)
- `GET /oauth/callback`: OAuth redirect; exchanges the code for tokens
- `POST /webhooks/hevy`: workout-created webhook; replies 200 right away, then fetches the workout from the Hevy API
- `GET /api/status`: connection status and recently received workouts
- `POST /auth/disconnect`: clears the stored tokens

## Notes

- Tokens and workouts are stored in `data/store.json` (git-ignored). That's fine for development; use a real database for production.
- The app stores a single connection, so it supports one user at a time.
- If `HEVY_WEBHOOK_SECRET` is set, webhook requests must send a matching `Authorization` header.
- The comic generation itself is a TODO in `handleWorkoutCreated` in `src/server.js`.
