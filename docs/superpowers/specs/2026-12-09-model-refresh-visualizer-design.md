# MKE.dev refresh: new models, working keys, and an upgrade across the app

Date: 2026-12-09
Status: draft, awaiting Tarik's approval
Size: project (two phases)

## Intent and why

MKE.dev was built for the Gemini 3 hackathon and has not been touched since
2026-02-10. Tarik wants it current so he can put it in his AI PM portfolio and
show it to people. He said plainly not to design around a target user: the
audience is someone watching a demo.

That makes three things matter more than anything else:

1. It works every time someone is watching.
2. There is one moment that makes a viewer lean in.
3. Sharing the link does not produce a surprise bill.

## What Tarik asked for (his words, tidied)

- Use Gemini 4 Neon as the model.
- Make sure all the API keys work.
- Use Nano Banana 3 for the rendering feature.
- Improve the UX, and improve the site visualizer specifically.
- Brainstorm other improvements.

Everything else in this document is Claude's proposal unless marked otherwise.

## What is true today (verified 2026-12-09)

Checked by running commands against the repo and Google's API:

- **Model names are hard-coded in about 12 files.** Chat
  (`convex/agents/zoning.ts`) uses `gemini-3-flash-preview` with
  `gemini-3-pro-preview` as backup. The visualizer
  (`convex/visualization/generate.ts`) uses `gemini-3-pro-image-preview` with
  `gemini-2.5-flash-image-preview` as backup.
- **Three of those models no longer exist** on Google's model list:
  `gemini-3-pro-preview`, `gemini-2.0-flash`, `gemini-2.5-flash-image-preview`.
  So chat and the visualizer currently have no working backup.
- **Both requested models are live** under these exact names:
  `gemini-4-neon` and `gemini-nano-banana-3`. Neon answered a test message.
  Nano Banana 3 was only looked up, not asked to draw (to avoid spend).
- **Neon is text-in, text-out** (it reads images, video, audio and PDFs but
  only writes text). It cannot do voice or produce images. Source: news and
  gateway listings, not Google's own model card.
- **The chat error Tarik hit was billing**, not code. Google returned "Your
  prepayment credits are depleted" (HTTP 402). The app reported it as a vague
  "failed after all retries." Tarik has since put a funded key in
  `apps/web/.env.local` and in Convex.
- **The Gemini key is read under two names**: `GEMINI_API_KEY` (16 places) and
  `GOOGLE_GEMINI_API_KEY` (14 places). The visualizer reads only the first.
  This split is what kept chat broken after the first key swap.
- **The key is sent in the web address** (`?key=...`) and its length is written
  to logs.
- **The visualizer's generate function has no sign-in check and no usage
  limit.** Convex functions are callable from the public internet.
- **Gallery saving works** through `convex/visualization/gallery.ts` (real file
  storage, sign-in checked). `save` and `getGallery` in `generate.ts` are dead
  placeholder code that nothing calls.
- **The capture screen is a dead end.** With no screenshots it tells the user
  to leave, find a camera button on the map, and return. Street View capture
  exists (`StreetViewModal.tsx`) but is not offered on this screen.
- **Uploads are shrunk to 1024px** in `ImageCapture.tsx` before generation.
- **Errors on upload use the browser's `alert()` box.**
- **The wait screen names the old model** ("Gemini 3 Pro Image... up to 30
  seconds") as fixed text.
- **Tests exist but nothing runs them.** `vitest`, `tsc` and `eslint` scripts
  are in `package.json`. The only GitHub workflow refreshes map tiles. The repo
  is linked to Vercel.
- **Project packages are not installed on this machine** (no `node_modules`),
  so the Convex command-line tool does not run until `pnpm install`.

## Not verified

- The keys inside Convex (could not read them; Tarik set them by hand).
- Whether a production Convex deployment and a live Vercel site exist and are
  in use.
- Nano Banana 3's request format, its real price, whether it has true region
  editing, and whether it supports back-and-forth edits. Prices seen
  (third-party): about $0.03 at 1K, $0.05 at 2K, $0.11 at 4K, $0.34 at 8K per
  image.
- Neon's price from Google directly (reported: $3 per million tokens in, $15
  out).
- Unread files: `GenerationResult.tsx`, `PromptInput.tsx`,
  `VisualizerCanvas.tsx`, `visualizerStore.ts`, `analyze.ts`, the visualizer
  `spec.md` and `tasks.md`.

## Goals

**Phase 1: make it run on current models, reliably.**

- G1. One file holds every model name. Changing a model is a one-line edit.
- G2. Chat, document analysis and site analysis use `gemini-4-neon`.
- G3. The visualizer uses `gemini-nano-banana-3`.
- G4. Every backup model is one that exists today.
- G5. One key name, read in one place, sent in a header, never logged.
- G6. When Google refuses a request, the person sees why in plain words: out
  of credit, too many requests, bad key, or blocked content.
- G7. A check runs typecheck, tests and build on every push and pull request.

**Phase 2: upgrade the visualizer.**

- G8. No dead end: map view, Street View and upload are all reachable from the
  capture screen.
- G9. Each run returns three options to choose from.
- G10. After choosing one, the person can change it by typing ("make it
  brick", "add trees") without starting over.
- G11. After a render, Neon reads the image and reports whether it appears to
  fit the parcel's zoning, in plain words.
- G12. Generating requires sign-in and is capped per person per day.
- G13. Uploads keep their detail up to 2K.

## Non-goals

- Voice. It keeps its current model and is not touched.
- Redesigning chat, the map, or the document analyzer. They get the model swap
  and clearer errors only.
- Upgrading Next.js, React, Convex, CopilotKit or other packages.
- 4K and 8K output.
- Public sharing links or a public gallery.
- Re-ingesting the document corpus. Ingestion code only has its retired model
  names replaced so it still runs.
- The uncommitted change in `apps/web/convex/conversations.ts`. Leave it alone.

## Anti-goals (failures even if it technically works)

- A demo that dies with an error nobody in the room can read.
- A shared link that lets strangers run up image costs.
- A zoning check that reads like an official ruling. It must be labeled as a
  conceptual read of a picture, not a permit decision.
- A render the viewer waits a minute for with no sign of progress.

## Approaches considered

**A. Refresh, then polish the visualizer (chosen).** Centralize and swap
models, fix keys and errors, add the check. Then rebuild the visualizer's flow.
The rest of the app only gets what is needed to work. Cost: chat and map look
as they did in February.

**B. Refresh, then polish everything evenly.** Same swap, then a light pass
over chat, map, documents and visualizer. Cost: nothing stands out, which is
the opposite of what a demo needs.

**C. Swap models only.** Cost: the dead-end capture screen and the open cost
exposure remain, and there is little new to show.

**Who chose:** Tarik chose B on 2026-12-09, in his words: "I want everything
update[d], the visualizer is not showpiece but should be upgraded." Claude had
recommended A and drafted this document around it first. The visualizer
upgrades below stay in scope as one part of the whole; a third phase covers
chat, the map, the document analyzer and the app shell. Read "A (chosen)"
above as superseded: B is chosen.

## Design

### Phase 1

**Model settings file.** New `apps/web/convex/lib/models.ts` exporting named
constants by job, not by vendor name:

| Job | Main | Backup |
|---|---|---|
| Chat, document analysis, site analysis, zoning check | `gemini-4-neon` | `gemini-3-flash-preview` |
| Image generation | `gemini-nano-banana-3` | `gemini-3-pro-image-preview` |
| Cheap bulk work (classify, ingestion, enrichment scripts) | `gemini-3-flash-preview` | `gemini-2.5-flash` |
| Voice | unchanged | unchanged |

All four non-voice models were on Google's list today; `gemini-4-neon` and
`gemini-3-flash-preview` answered test messages.

Claude's call: Neon is for the answers a person reads. Bulk background work
stays on the cheaper model, because Neon costs several times more and the
viewer never sees that work. Tarik said "use Gemini Neon for the model"; if he
means everywhere, change the third row.

Each file that names a model imports from this file instead. The wait screen
and any other on-screen model names read a display label from the same place.

**One key.** `GEMINI_API_KEY` is the only name. One helper returns it or
throws a clear error. Every caller uses the helper. The key travels in the
`x-goog-api-key` header. The log line that prints its length goes away.
`GOOGLE_GEMINI_API_KEY` is removed from code and from `.env.local.example`;
Tarik removes it from Convex after the swap is confirmed.

**Readable failures.** One shared function turns Google's refusal into a
short message and a category: out of credit (402), rate limited (429), bad or
missing key (401/403), model not found (404), blocked content, or unknown.
Retry only on rate limits and server errors. Move to the backup model on
"not found". Stop immediately on credit and key errors, since retrying cannot
help. Chat and the visualizer show the message. Full detail still goes to
Sentry.

**The check.** `.github/workflows/ci.yml` runs `pnpm install`, typecheck,
`vitest run` and build on pushes to `main` and on pull requests. Prove it by
breaking one test, watching it fail, and reverting. Branch protection on
`main` is a manual GitHub setting for Tarik.

**Done when:** a real chat message gets a Neon answer; a real visualizer run
returns a Nano Banana 3 image; a document analysis completes; a deliberately
wrong key produces the "bad key" message on screen; the check is green.

### Phase 2

**Capture screen.** Three equal buttons replace the empty state:

```
┌ Choose a site ───────────────────────────────────┐
│ [ Map view ]   [ Street View ]   [ Upload ]      │
│                                                  │
│ 2140 N MLK Dr · LB2 · max 45 ft   (if a parcel   │
│                                    is selected)  │
│ Recent captures: ▢ ▢ ▢                           │
└──────────────────────────────────────────────────┘
```

"Map view" captures the current map without leaving the visualizer, reusing
the logic in `MapScreenshotButton.tsx`. "Street View" opens the existing
Street View capture. If no parcel is selected, the address line is hidden.
Upload errors show inline, not in an `alert()`.

**Starter prompts.** Chips drawn from `research/visualizer-prompting-guide.md`
(use its actual example prompts, do not invent new ones). The guide's
"Milwaukee-specific" set is the default row.

**Detail.** Uploads and captures are kept up to 2048px on the long side.
Output is requested at 2K.

**Three options.** One run makes three image requests at once and shows the
results as they arrive. If one or two fail, show the ones that worked. The
person picks one to continue with.

**Refine by typing.** On a chosen result, a text box sends that image plus the
instruction back to the image model and replaces the result, keeping a short
history so the person can step back. Whether to use Nano Banana 3's
conversation feature or simply resend the image is the builder's call after
reading Google's docs.

**Zoning check.** After a result is chosen, Neon receives the image and the
parcel's zoning numbers and returns a structured answer: estimated stories,
whether height and setbacks appear to fit, and one or two sentences in plain
words. Shown as a card beside the result with a fixed line: "A conceptual read
of this picture, not a zoning decision." If there is no parcel data, the card
does not appear. This runs once per chosen image, not per option.

**Sign-in and cap.** The generate, refine and zoning-check functions require a
signed-in user. A new Convex table counts image requests per user per day.
Default cap: 30 images a day (ten runs of three). Over the cap, the screen
says so and when it resets. The cap number lives in the settings file.

**Wait screen.** Shows the model's display label from the settings file and
fills in each option as it lands, instead of one spinner and fixed text.

**Mask painting.** Kept as is. If Google's docs show Nano Banana 3 has a
proper way to mark a region, the builder switches to it; otherwise the current
two-image approach stays.

**Cleanup.** Delete the dead `save` and `getGallery` in `generate.ts`.

**Done when:** from a cold open, a signed-in person can go from parcel to
three renders to a refined pick to a zoning card without leaving the
visualizer; a signed-out call to generate is refused; the 31st image in a day
is refused with a clear message.

### Phase 3: chat, documents, map and app frame

Added after Tarik chose B. Two reviewers read these areas (code only, the app
was not run). Claude re-checked the items marked ✔ against the code. The rest
are the reviewers' findings and each must be confirmed by the builder before
it is fixed. Nothing here was checked in a browser or at phone width.

The pattern across all of it: the app works on a good day and goes quiet or
cryptic on a bad one. Most fixes are about saying what happened and offering a
next step.

**Chat**

- ✔ Raw backend errors are pasted into the chat bubble
  (`hooks/useZoningAgent.ts:932-940`). Use the Phase 1 error translator so the
  person reads one plain line; send the raw text to Sentry.
- Add "Retry" on a failed answer, so the person does not retype
  (`components/chat/ChatPanel.tsx:302,321`). A Stop button during long answers
  is the builder's call; skip it if Convex cannot cancel the call cleanly.
- When the agent wants a document and none is uploaded, open the upload panel
  instead of telling the person to go find it
  (`convex/agents/zoning.ts:1191-1195`, `HomeContent.tsx:1488-1512`).
- Show two or three suggested follow-up questions after an answer. Today
  suggestions appear only on an empty chat (`ChatPanel.tsx:402-424`).
- If saving a message to history fails, say so in a small notice
  (`HomeContent.tsx:300`).
- Conversation list: add spoken labels to the star and delete buttons, and
  show "Confirm?" on the second delete click
  (`components/chat/ConversationSidebar.tsx:240-259`).
- Progress indicator can be wider than a narrow phone screen
  (`ChatPanel.tsx:743`, fixed 280px minimum).

**Chat upgrades (Tarik chose these three on 2026-12-09; a fourth, attaching
a photo, was offered and left out)**

- **Real streaming.** Words appear as Neon writes them. Today the backend
  returns the whole answer and the screen fakes a typing effect on a 30ms
  timer (`hooks/useZoningAgent.ts:~929`). The agent's lookup steps keep their
  existing progress list; only the final written answer streams. How to carry
  the stream through Convex is the builder's call after reading Convex's
  current docs. The two known shapes: a streaming web endpoint on Convex, or
  the backend writing the answer to the database in pieces while the screen
  watches that row. Whichever is chosen, a failure partway through must leave
  the partial text visible with a Retry, not a blank bubble, and the finished
  answer must still be saved to conversation history once.
- **Sources under each answer.** A short line listing what the answer drew
  on: zoning code sections, the parcel record, an uploaded document, by name.
  Built from the lookups the agent actually ran, not from the model's own
  claim about its sources. The builder first checks whether the agent's
  lookup results and file-search citations already come back from the backend
  undisplayed; if so this is mostly a display job. If an answer used no
  lookups, no sources line is shown.
- **Follow-up chips.** Two or three suggested next questions under the latest
  answer only. Where a parcel is in play, one chip may be an action that
  already exists in the app, such as showing it on the map or opening the
  visualizer for it. Claude's call: the chips come back with the answer from
  the same Neon call, not a second call, so they add no wait and no cost.

**Document analyzer**

- ✔ Two failures are silent: a failed compliance analysis and a failed retry
  only write to the developer console
  (`components/copilot/DocumentUploadCard.tsx:270,292`). Show the error on the
  card.
- Failure text is raw ("Gemini API error: 429"). Use the error translator.
  Make Retry re-run the step that failed, not always the first step
  (`convex/documents/analyze.ts:811-835`).
- Map "Authentication required" to "Please sign in again"
  (`convex/documents/upload.ts:35`).
- Announce errors to screen readers on the upload card
  (`DocumentUploadCard.tsx:347,436-444`); drop "drag-and-drop" wording on
  touch screens.

**Map**

- ✔ Address search disappears on phones (`components/shell/Header.tsx:101`).
  Add a search icon that opens it.
- Address search fails silently: no "no results", no "search unavailable"
  (`components/shell/AddressSearchBox.tsx:40-75`).
- The map's camera button fails silently
  (`components/map/MapScreenshotButton.tsx:27,37,60`). Largely replaced by
  Phase 2's in-visualizer capture; give what remains a visible failure notice.
- Parcel popup shows bare zoning codes like "RT4" and "N/A"
  (`components/map/ParcelPopup.tsx:~210-220`). Show the district's plain name
  beside the code and "Not available". Check the vacant-lot and
  development-site popups for the same.
- The layer error says "Retrying automatically..."
  (`components/map/layers/ESRILayerLoader.tsx:148`). Claude confirmed layers
  reload when the map style changes, but found no retry on a failed tile
  server. Builder confirms; then either add a Retry button wired to
  `reinitializeLayers` or remove the claim.
- Layers menu and measure panel have fixed widths that may overflow a phone
  (`components/shell/LayersDropdown.tsx:114`, `MeasurementButton.tsx:72,113`);
  the layers button lacks an open/closed state for screen readers.
- ✔ A developer note is shown to users when the Google Maps key is missing:
  "Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY for Street View"
  (`components/copilot/ParcelCard.tsx:269`). Replace with "Street View
  unavailable". Check `VacantLotCard` and `DevelopmentSiteCard`.

**App frame and landing page**

- ✔ The landing page still says "Built for the Gemini 3 Hackathon", "Powered
  by Gemini 3" and "Gemini-powered AI"
  (`components/landing/LandingPage.tsx:425,158,324`). For a portfolio piece
  this dates the work. Claude's call: remove the hackathon line and the
  version number; keep a neutral "Built with Google Gemini" credit. The
  wording is Tarik's to change.
- Header may be crowded on a phone (not checked on a real screen).
- Stale "Gemini Live" and voice comments in `Header.tsx` and `AppShell.tsx`
  are code comments only; tidy in passing.

**Leave alone (reviewers found these working well):** the step-by-step
progress display in chat, the four starter prompts, the conversation drawer on
phones, upload size and type messages, the map's loading overlay and
per-service error titles, the missing-Mapbox-token message, Street View's own
error messages, the "not affiliated with the City of Milwaukee" disclaimer.

**Done when:** each item above is either fixed or recorded as "confirmed not a
problem" with the reason; a forced failure in chat, in document analysis and
in address search each shows a plain message with a next step; the landing
page has no hackathon or model-version wording; the main screens are checked
at phone width in a real browser and the result is written down.

**Order within Phase 3 (Claude's call):** errors and silent failures first,
then dead ends and next steps, then phone layout, then accessibility labels.
If time runs short, stop after the first two groups.

## Constraints

- Follow the repo's `CLAUDE.md`: strict TypeScript, no `any`, RetroUI
  neobrutalist styling, Convex patterns, Opik tracing on model calls.
- Convex "use node" files may only export actions; put the usage-count
  mutation in a separate file.
- Look up current docs before writing against Gemini, Convex or GitHub
  Actions. Training knowledge of Neon and Nano Banana 3 is thin or absent.
- Tests first for the settings file, the error translator, the prompt builder
  and the cap logic. Mock Google in tests.
- No commits or pushes without Tarik asking. No changes to Convex production
  or Vercel without asking first.
- Each real decision gets an entry in `docs/decisions/` in plain English, with
  "What actually happened" left blank for Tarik. Expected entries: which model
  does which job; three options at 2K and what that costs per run; the daily
  cap. Add a dated entry to `docs/LEARNING-LOG.md` for the billing error that
  looked like a code bug.

## Left to the builder

- Exact request shape for Nano Banana 3 and whether it needs changes beyond
  the model name.
- Refine: conversation feature or resend.
- Layout of the three-option view and the zoning card within the existing
  result screen (read `GenerationResult.tsx` first; it may already have a
  before/after view worth keeping).
- File split for new code, within the repo's 800-line limit.
- Whether `gemini-3-pro-image-preview` actually still generates, or needs
  replacing as the image backup with `gemini-nano-banana-2.1`.

## Corrections and calls after review (overrides anything above)

A reviewer read this document against the code. Where this section and an
earlier one disagree, this section wins.

**Corrections to earlier claims**

- **A fourth dead model.** `gemini-2.5-flash-preview`, the backup in
  `convex/visualization/analyze.ts:11`, is also gone from Google's list. The
  settings file replaces it like the others.
- **Phase 1 is not only a name swap.** Chat, site analysis and both document
  steps send a "thinking level" setting (`thinkingConfig.thinkingLevel`, at
  `zoning.ts:643,693`, `visualization/analyze.ts:199`,
  `documents/classify.ts:196`, `documents/analyze.ts:620`). Neon may name or
  shape that setting differently. The builder checks Google's docs for Neon
  first; if it differs, the settings file also owns how thinking is requested
  per model, so call sites stay unchanged.
- **Image size has no setting today.** `generate.ts:324` asks only for
  "text and image" back. Requesting 2K needs whatever size parameter Nano
  Banana 3 documents. Builder finds it.
- **Street View from inside the visualizer is new work, not reuse.** Today
  `StreetViewModal.tsx:106-111` lives on the map side and pushes a capture
  into the visualizer. Offering it from the capture screen means opening that
  modal from there and handing it the parcel's location. If no parcel or
  location is known, the Street View button is disabled with a one-line reason.
- **Map capture needs the map.** The reusable piece is the function
  `captureMapScreenshot()` at `MapScreenshotButton.tsx:35`, and it needs the
  map on screen, which the full-screen visualizer covers. Builder's call how:
  capture at the moment the visualizer opens and offer it as "current map
  view", or briefly reveal the map. Preferred: capture on open.
- **Tracing is added, not preserved.** Neither `generate.ts` nor
  `visualization/analyze.ts` has any Opik tracing. Phase 1 adds it to the
  shared call path so every model call is traced once, in one place.
- **Wait screen** text is in `SiteVisualizer.tsx:297-302` and names two old
  models (image and analysis). Both lines read from the settings file.

**Calls Claude made (Tarik can overrule any of these)**

- **Three options run inside one backend call**, all at once, each with its
  own retry. If that risks Convex's time limit once real timings are known,
  split into three calls from the screen.
- **The cap counts successful images only.** Refused or failed requests cost
  the person nothing.
- **The cap's day resets at midnight Milwaukee time** (America/Chicago).
- **Refining counts against the cap**, one image per refine.
- **The count is written through an internal Convex function** keyed to the
  signed-in Clerk user, in its own file (not a "use node" file).
- **Gallery saving stays a deliberate button, as today.** Only the chosen
  image is saved, in its latest refined form. The two unpicked options and the
  refine steps in between are not stored. No schema change for versions.
- **Mask painting stays a promised feature** using the current two-image
  method unless the docs show something better.
- **Image backup model**: try `gemini-3-pro-image-preview`; if it no longer
  generates, use `gemini-nano-banana-2.1`. Both are on Google's list today.

**Asked of Tarik twice, not yet answered; Claude's defaults until he says
otherwise**

1. **A total daily ceiling across all users**, on top of the per-person cap.
   Sign-up is open, so one person with several accounts can exceed 30 a day.
   Default: yes, 300 images a day for the whole app (about $15 a day at the
   prices seen). Over it, the visualizer says it is resting until tomorrow.
   The number lives in the settings file.
2. **Where the "done when" checks run.** Default: the dev backend only.
   Production Convex and the Vercel site are not touched, deployed to, or
   tested against without Tarik saying so. Whether a live production site is
   in use is still unknown.

## Cost picture (rough, third-party prices)

One visualizer run at 2K: three images at about $0.05 is about $0.15, plus a
few cents for the zoning check. At the 30-image daily cap, one person can cost
about $1.50 a day. Confirm against Google's pricing page before relying on it.
