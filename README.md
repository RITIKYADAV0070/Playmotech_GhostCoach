# Ghost Coach

Ghost Coach is an AI-powered cricket batting assistant built for the Playmotech engineering assignment. The wedge is simple: most AI demos stop at feedback, but players need an improvement loop. This prototype turns every valid stance photo into a score, one priority fix, one drill, visual body callouts, session memory, comparison, and a progress trend.

## Product Scenario

The target player is a beginner or intermediate cricket batsman who practices between formal coaching sessions. They may not always have a coach watching them, and even when they do, they often forget exactly what to improve next. Ghost Coach acts like a lightweight practice companion: upload a stance photo, get a coach-style report, ask follow-up questions, and track whether the score improves across sessions.

## Features

- Player registration and login
- Cricket-specific player profile: role, age, and experience level
- JPEG/PNG stance upload with 5MB validation
- Gemini Vision analysis when `GEMINI_API_KEY` is configured
- Demo fallback mode when no API key is present, so reviewers can test the full flow immediately
- Image suitability validation before scoring: non-cricket or unclear uploads are marked as needing a retake instead of receiving fake positive coaching
- Structured coaching report: score, strengths, areas to improve, priority fix, drill, confidence, next-session focus
- Visual body callouts over the uploaded image for head position, front shoulder, bat lift, and base width
- Persistent session history with thumbnails and expandable reports
- Session-aware AI chat
- Progress chart across sessions
- Latest-vs-previous comparison view
- Responsive web UI for desktop and mobile

## Stack

- Frontend: HTML, CSS, and browser JavaScript
- Backend: Node.js using built-in modules
- Persistence: local JSON database in `data/`
- AI: Google Gemini Vision API, defaulting to `gemini-2.5-flash` with backup flash models for temporary capacity errors

I intentionally kept the stack dependency-light so the app can run in under five minutes and the reviewer does not need to debug package installation. For a production version, I would move to React, a real SQL database, object storage for uploads, and stronger session management.

## Architecture

```text
public/
  index.html      Browser views and templates
  app.js          Client-side state, upload flow, reports, history, chat, progress, comparison
  styles.css      Responsive product UI

src/
  config.js       .env loading and runtime settings
  auth.js         Password hashing, token creation, user serialization
  storage.js      Local JSON persistence for users, sessions, and chats
  ai.js           Image validation, Gemini prompts, report normalization, chat prompt
  http.js         JSON response and request body helpers
  routes.js       REST API handlers

server.js         Static file serving and API routing
```

The backend is intentionally separated by responsibility so the AI prompt, authentication, persistence, and routing can evolve independently.

## Setup

1. Copy the environment file:

```bash
cp .env.example .env
```

2. Optional: add a Gemini key in `.env`.

```bash
GEMINI_API_KEY=your_google_ai_studio_key_here
GEMINI_MODEL=gemini-2.5-flash,gemini-2.0-flash,gemini-flash-latest
```

If the key is missing, the app still runs in demo mode with realistic structured feedback.

3. Start the app:

```bash
npm start
```

4. Open:

```text
http://localhost:3000
```

## AI Prompt Design

The prompt is cricket-specific and profile-aware. It tells the model the player's role, experience level, and age, then forces a strict JSON shape. This avoids a generic wall of text and makes the feedback display reliable.

The first AI decision is not the score. It is whether the image is valid for cricket batting stance analysis. If the image does not clearly show a batsman, bat, and stance/body position, the model must return `isValidCricketStance: false`, score `0`, and ask the player to retake the upload. This prevents random photos from receiving confident coaching feedback.

For valid images, Gemini also returns `bodyCallouts` with approximate x/y positions and coaching notes. The frontend overlays those callouts on the uploaded image, giving the reviewer a visual coaching layer instead of only text feedback.

The coaching report is designed around actionability:

- A score gives the player a simple benchmark.
- Strengths keep the feedback encouraging.
- Areas to improve explain technical flaws in plain English.
- The priority fix prevents the player from trying to change everything at once.
- The drill turns feedback into practice.
- Confidence communicates uncertainty when the image is unclear.

## Edge Cases Handled

- Invalid image type
- Images over 5MB
- Duplicate account email
- Incorrect login
- Missing Gemini API key
- AI/API failure surfaced to the user
- Empty history and progress states
- Invalid or non-stance cricket photos
- Comparison requires two valid sessions
- Mobile layouts

## What I Would Build Next

- Pose/keypoint detection to replace approximate AI callout positions with measured body landmarks
- Side-by-side video comparison and frame-by-frame feedback
- Coach dashboard for academies
- Team/academy accounts
- Video upload and frame-by-frame feedback
- Real upload storage with signed URLs
- PostgreSQL schema with proper indexing
- JWT expiry and refresh tokens

## Demo Script

For the Loom walkthrough:

1. Register as a beginner batsman.
2. Explain that Ghost Coach is built for players practicing between coaching sessions.
3. Upload a batting stance photo.
4. Walk through the structured report.
5. Ask the chat: "What should I practice tomorrow?"
6. Point out visual body callouts on the uploaded image.
7. Open history to show the saved session.
8. Open progress to show the score trend.
9. Open comparison to show latest vs previous session.
