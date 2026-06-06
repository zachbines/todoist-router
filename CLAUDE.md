# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install` — install dependencies (requires Node >= 18).
- `npm start` — run the webhook server (listens on `PORT`, default 3000).

There is no test suite, lint, or build step configured.

## Architecture

Single-file Express service (`index.js`) that receives Todoist webhooks and forwards selected events as emails via Resend.

Request flow on `POST /webhook`:
1. `express.json` parses the body while a `verify` callback stashes the raw bytes on `req.rawBody`. The raw bytes — not the re-serialized JSON — must be used for signature verification; changing the JSON middleware or reading the body elsewhere first will break HMAC checks.
2. `verifyTodoist` computes `HMAC-SHA256(TODOIST_CLIENT_SECRET, rawBody)` (base64) and compares to the `x-todoist-hmac-sha256` header with `crypto.timingSafeEqual`. Mismatched-length buffers would throw, so the length check guards the compare.
3. The handler **acks 200 immediately**, then does work asynchronously. This is intentional: Todoist retries on timeout or non-200, so any downstream failure (Resend outage, etc.) must not delay or fail the ack. Do not move the email send before `res.status(200)`.
4. Only `item:added` events are processed. A task is forwarded if it belongs to `TARGET_PROJECT_ID` **or** carries the `HighPriority` label (label match works regardless of project).

## Environment variables

All are required for the running service; the process will silently misbehave if any are missing.

- `TODOIST_CLIENT_SECRET` — shared secret for webhook HMAC verification.
- `TARGET_PROJECT_ID` — Todoist project whose new tasks are forwarded.
- `RESEND_API_KEY` — Resend API key.
- `MAIL_FROM` — sender address (must be verified in Resend).
- `NOTIFY_EMAIL` — recipient address.
- `PORT` — optional, defaults to 3000.
