# Nexus Evaluator

**Smarter Evaluation. Clearer Progress.**

Nexus Evaluator is an AI-powered educational evaluation platform supporting subjective answer-sheet grading (CBSE, BSEB, ICSE, State Boards, College) and optical/AI OMR evaluation & sheet generation, with English & Hindi localization and Light / Dark / Auto themes.

## Firebase Integration Included

This repository includes the full Firebase configuration so any deployment connects to the same Firestore database and Firebase Authentication project out of the box:

- `firebase-applet-config.json` — Public Firebase Web SDK configuration (`projectId: "anifine-f0be7"`, `firestoreDatabaseId: "ai-studio-49306915-2b5e-423e-9c68-19dbfc033f73"`).
- `firestore.rules` & `firebase-blueprint.json` — Firestore security rules and data schema.
- `firebase.json` & `.firebaserc` — Firebase CLI project and Firestore database mapping (`firebase deploy --only firestore:rules`).

> **Important for Deploying to a New Domain (Netlify, Render, Railway, Cloud Run, Vercel, Custom Domain):**
>
> Firebase Authentication blocks popup sign-in on unrecognized hostnames (`auth/unauthorized-domain`). After deploying to a new URL, open **Firebase Console → Project `anifine-f0be7` → Authentication → Settings → Authorized domains** and add your deployed domain (for example `your-site.netlify.app` or `your-domain.com`).

## Deploying to Netlify

`netlify.toml` and `netlify/functions/api.ts` are configured out of the box so `/api/*` routes run on Netlify Functions v2 with NDJSON streaming and `@netlify/blobs` for multi-page staged uploads:

1. Connect the repository in **Netlify → Add new site → Import an existing project** (Build command: `npm run build`, Publish directory: `dist`).
2. Add the environment variable **`GEMINI_API_KEY`** under **Site configuration → Environment variables**.
3. Deploy the site, copy your `.netlify.app` hostname, and add it to **Firebase Console → Authentication → Settings → Authorized domains**.

## Environment Variables

Set the following on your hosting platform:

- `GEMINI_API_KEY` *(required)* — Server-side Gemini API key used by `/api/*` evaluation routes.
- `NODE_ENV=production` *(recommended in production for Express deployments)* — Serves the compiled `dist/` frontend alongside the Express API.
- `PORT` *(optional, defaults to `3000`)* — Automatically picked up from cloud hosts.

Optional Firebase overrides (only needed if pointing a fork to a different Firebase project):
- `VITE_FIREBASE_*` (build-time client overrides)
- `FIREBASE_PROJECT_ID` / `FIREBASE_SERVICE_ACCOUNT_JSON` (optional server overrides)

## Run & Deploy Commands

```bash
# Install dependencies
npm install

# Run development server (Express + Vite on port 3000)
npm run dev

# Build frontend for production
npm run build

# Start production full-stack server
npm start

# Deploy Firestore rules updates (if modified)
npx firebase-tools deploy --only firestore:rules
```
