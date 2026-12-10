# 001. Which AI model does which job

## Decision

Anything a person reads uses Gemini 4 Neon, images use Nano Banana 3, cheap background work uses Gemini 3 Flash, and every model name lives in one settings file.

## Why this came up

MKE.dev is a civic app that answers questions about Milwaukee development. It runs on AI models (programs from Google that read and write text or make images). The app had not been touched since February 2026. Its model names were scattered across about a dozen files, and several named models Google had since retired. We only found that by asking Google for its current list. If we got this wrong, answers would get worse or the bill would grow, and the next retirement would mean another hunt through the code.

## Options

1. **Neon for everything.** Simplest. But we would pay the premium rate for bulk background work, and one feature (below) would break.
2. **Keep the old models and replace only the retired ones.** Cheapest. But the answers people read would stay on an older model.
3. **Split by job.** Better answers where people look, cheaper models where they do not. The cost is that there are now several models to keep track of.

## What we chose and why

Option 3. Claude recommended it and Tarik approved the written design.

- Chat answers, document analysis and site analysis use Gemini 4 Neon. If Neon fails, the app falls back (switches to a backup model) to Gemini 3 Flash.
- Images use Nano Banana 3. The backup is the previous image model, Gemini 3 Pro Image.
- Cheap background work (sorting uploaded documents by type, document-ingestion jobs, which are jobs that load city documents into the app's search) uses Gemini 3 Flash, the cheaper and faster model. The backup is Gemini 2.5 Flash.
- Voice was deliberately left on its existing model.
- Neon's reported list price is about $3 per million input tokens and $15 per million output tokens (a token is roughly three-quarters of a word). These are third-party reported figures, not confirmed from a Google price page.
- All names now sit in one file, `apps/web/convex/lib/models.ts`. Convex (the app's backend service, which stores data and runs the server-side functions) reads from it.

Two facts shaped the design:

- "Deep analysis" saves a large body of text with Google once so later questions can reuse it. This is called a context cache. It stays on the older Flash model because Neon's listing with Google does not include the ability to create a cache. We checked Google's live model listing on 2026-12-09.
- Neon rejects the lowest "thinking level" setting (a dial for how much the model reasons before answering). It accepts low, medium and high, but returns an error for "minimal". The app's quick lookups used to send "minimal". The settings file now records the lowest level each model accepts and quietly raises any request that is below it. We checked this live: a question sent with "minimal" was answered by Neon on the first try.

## What we gave up

- Neon costs more per answer than the older models, and we have not confirmed its price.
- Two tiers of model means the answers and the background sorting can disagree in quality.
- The split has to be maintained as Google changes its lineup.
- Deep analysis does not get the newest model.

## How we'll know if this was right

- The server log (the running record the backend keeps of what happened) stays quiet during normal chat. The shared caller writes one log line only when a call needed a retry (a second attempt), dropped to the backup, or failed. Silence means the first-choice model answered on the first try.
- The monthly Google bill is compared with the month before the change, and any large rise is explained.
- The next model retirement is fixed by editing one file.

## What actually happened

<!-- Tarik fills this in later, in his own words -->
