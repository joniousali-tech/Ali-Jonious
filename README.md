# HEPORANAZI

HEPORANAZI is a full-stack bilingual (Persian RTL & English LTR) AI assistant platform built with React, TypeScript, Tailwind CSS, Express, Google Gemini (`@google/genai`), optional Groq / OpenAI / DeepSeek providers, Firebase Authentication, and Cloud Firestore.

## Architecture
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (`src/`)
- **Backend**: Node.js + Express (`server.ts`, `server/ai.ts`, `server/files.ts`, `server/auth.ts`)
- **AI Providers**: Built-in server-side free-tier Gemini (`gemini-4-hydrogen` with automatic `gemini-3.1-flash-lite` fallback, supporting chat, image vision, PDFs, and code files) plus optional Groq, OpenAI, and DeepSeek support
- **File & Image Processing**: Server-side magic-byte validation for images (`PNG`, `JPEG`, `WEBP`, `GIF`), PDF text extraction (`unpdf`), and UTF-8 text/code parsing (`<= 6 MB` per file, up to 4 files)
- **Authentication**: Firebase Authentication (Google Sign-In + Email/Password with email verification & password recovery)
- **Private Cloud Database**: Cloud Firestore (`users/{uid}`, `conversations`, `messages`, `settings`)

## Environment Variables (`.env.example`)
- `GEMINI_API_KEY`: Built-in free-tier Gemini API key (multimodal: text, images, PDFs, code)
- `GEMINI_MODEL`: Allowlisted model (`gemini-4-hydrogen` or `gemini-3.1-flash-lite`)
- `GROQ_API_KEY`: Optional free-tier Groq key
- `OPENAI_API_KEY` / `DEEPSEEK_API_KEY`: Optional paid provider keys
- `APP_URL`: Application hosting URL

## Privacy & Security Isolation
- Every user's profile, preferences, conversations, messages, and settings are isolated under `users/{uid}` and enforced by `firestore.rules`.
- Administrators (`admins/{uid}` or primary verified admin email) can monitor server health and aggregate counters, and are explicitly blocked by `firestore.rules` from reading private user profiles or conversations.
- Protected backend routes (`/api/chat/stream`, `/api/admin/*`) verify Firebase ID tokens via `firebase-admin/auth`.

## Commands
- `npm run dev` — Start Express + Vite dev server on port 3000
- `npm run build` — Build frontend bundle to `dist/`
- `npm start` — Run production server (`node server.ts`)
- `npm run lint` — TypeScript typecheck
- `npm run lint:rules` — Validate `firestore.rules` with `@firebase/eslint-plugin-security-rules`
