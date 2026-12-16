# Deploying the generator as a server

The app is a single Node server (`server.js`) that serves the page at `/` and the API at `/api/generate`.

## Environment variables

| Variable | Example | Purpose |
|---|---|---|
| `AI_BASE_URL` | `https://your-ai-host/v1` | OpenAI-compatible endpoint for your AI |
| `AI_MODEL` | `your-model-name` | Model name on that endpoint |
| `AI_API_KEY` | (secret) | Only if the AI endpoint needs a key |
| `MAX_PER_HOUR` | `10` | Generations allowed per visitor IP per hour |
| `PORT` | `3000` | Port the server listens on (hosts usually set this) |

## Run with Docker

```
docker build -t mc-generator .
docker run -p 3000:3000 \
  -e AI_BASE_URL=https://your-ai-host/v1 \
  -e AI_MODEL=your-model-name \
  -e AI_API_KEY=your-key \
  mc-generator
```

Then open http://localhost:3000.

## Run without Docker

```
npm install
AI_BASE_URL=... AI_MODEL=... npm start
```

## Hosting notes

- Any container host works (Render, Railway, Fly.io, a VPS). Set the environment variables in the host's dashboard, never in the code.
- Put it behind HTTPS before taking public traffic.
- The rate limit is in memory, so it resets on restart and isn't shared between multiple instances. Run one instance, or add a shared store if you scale out.
- The AI endpoint must be reachable from the server, not from the visitor's browser.
