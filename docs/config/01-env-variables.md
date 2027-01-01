# 01 — Environment Variables

Loaded in `apps/api/src/config/env.ts` (`apps/api/.env` first, then root `../../.env` fallback; `dotenv` defaults to `override: false`, so precedence is shell env > `apps/api/.env` > root `.env`).

*Last checked: 2027-01-01*

| Variable | Scope | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `HOST` | API | `127.0.0.1` | Bind host (`Dockerfile.api` sets `0.0.0.0`) | `apps/api/src/config/env.ts:29` |
| `PORT` | API | `5000` | Express HTTP port | `apps/api/src/config/env.ts:30` |
| `VECTOR_STORE` | API | `local` | Vector backend (`local` or `chroma`) | `apps/api/src/config/env.ts:31` |
| `CHROMA_URL` | API | `http://localhost:8000` | ChromaDB server URL when `VECTOR_STORE=chroma` | `apps/api/src/config/env.ts:34` |
| `CHROMA_COLLECTION` | API | `knowledge_vault_chunks` | ChromaDB collection name | `apps/api/src/config/env.ts:35` |
| `CORS_ORIGIN` | API | `http://localhost:5173` | Allowed frontend origin | `apps/api/src/config/env.ts:36` |
| `ALLOW_NULL_ORIGIN` | API | `false` | Allow `Origin: null` (set to `true` by Electron main process) | `apps/api/src/config/env.ts` |
| `ENABLE_AUTH` | API | `false` | Enforce session-cookie authentication on protected `/api/*` routes | `apps/api/src/config/env.ts` |
| `SESSION_TTL_HOURS` | API | `168` | Session cookie lifetime in hours (`1`–`8760`, default 7 days) | `apps/api/src/config/env.ts` |
| `AUTH_COOKIE_SECURE` | API | `false` | Force `Secure` flag on session cookies (auto-enabled on HTTPS) | `apps/api/src/config/env.ts` |
| `AI_PROVIDER` | API | auto / `gemini` | Active provider (`groq` or `gemini`); auto-selects whichever key is present | `apps/api/src/config/env.ts:17` |
| `GROQ_API_KEY` | API | `""` | Optional Groq API key (`gsk_...`) | `apps/api/src/config/env.ts:13` |
| `GROQ_MODEL` | API | `openai/gpt-oss-120b` | Primary Groq model (pool rotates 3 models on `429`) | `apps/api/src/config/env.ts:41` |
| `GEMINI_API_KEY` | API | `""` | Optional Google Gemini API key | `apps/api/src/config/env.ts:9` |
| `GEMINI_MODEL` | API | `gemini-3.5-flash-lite` | Default Gemini model | `apps/api/src/config/env.ts:39` |
| `VITE_OFFLINE_DESKTOP` | Web | unset | Set to `true` to bypass web auth/landing for desktop builds | `apps/web/src/config/appMode.ts` |
| `ENABLE_OCR` | API | `false` | Set to `true` to recognize English text on PDF pages with no embedded text | `apps/api/src/config/env.ts` |

### Scanned PDFs

Install Poppler (`pdftoppm`) and Tesseract with the English (`eng`) trained data on
the machine or container running the API. Both commands must be on its `PATH`.
Then set `ENABLE_OCR=true` and restart the API. The default container and desktop
packages do not bundle these tools.

PDF pages with embedded text keep their usual extraction path. Empty pages
are processed in order with their original page numbers. Rendering and
recognition run locally, each with a 30-second limit. A failed OCR step
reports the page number. With OCR disabled, a fully scanned PDF reports how
to enable it.
