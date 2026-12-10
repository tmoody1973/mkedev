# 002. Errors reach the screen as plain sentences

## Decision

When a call to Google fails, the app sorts the failure into one of eight kinds, shows a plain sentence for that kind, and writes the technical detail to the server log (the running record the backend keeps of what happened).

## Why this came up

On 2026-12-09 chat failed with a long technical message ending "Failed to get valid response from Gemini after all retries and fallback attempts". It looked like a code bug. The real cause was billing. Google was answering every request with "Your prepayment credits are depleted" (HTTP status 402, the standard code for "payment needed"). The app retried six times, tried a backup model (an AI model, a program from Google that reads and writes text or makes images) that had been retired, and then showed the generic failure. The real reason never reached the screen or an easy-to-find log line.

A second problem kept it broken after the first fix. The code read the API key (the password the app uses to call Google) under two different names, `GEMINI_API_KEY` in some files and `GOOGLE_GEMINI_API_KEY` in others. These names are environment variables (named settings stored outside the code). After a new, funded key was added under one name, features reading the other name still used the old, empty one. The code now reads one name, `GEMINI_API_KEY`, everywhere.

If we got this wrong, the next outage would be just as hard to diagnose.

## Options

1. **Leave errors as they were and fix only the billing.** Zero work. But the next failure is just as opaque.
2. **Show Google's raw message on screen.** Honest, but unreadable, and it could expose internal detail.
3. **Translate into a small fixed set of plain sentences and log the raw detail.** More work up front, and some failures will not fit neatly.

## What we chose and why

Option 3. It was a joint call. Tarik reported the error and asked for all keys to work. Claude proposed the design and Tarik approved it.

- One translator sorts failures into eight kinds: out of credit, busy (rate limited, meaning Google is turning away requests because there are too many), key missing or rejected, model no longer available, request declined, Google server problem, network problem, and unknown. A review before merge caught that the first version would have read an ordinary busy signal as out of credit, because both of Google's messages mention billing. The rule now looks only for the credit wording.
- Each kind gets a plain sentence. Two examples: "The AI service is out of credit. The site owner needs to top up the Google AI account." and "The AI service is busy right now. Wait a minute and try again."
- One shared caller is used by all features. It retries only when retrying can help (busy, server trouble, network). It moves to the backup model when the first choice is missing or keeps failing. It stops immediately, with no retries, when the account is out of credit or the key is bad.
- One quirk of Convex (the app's backend service, which stores data and runs the server-side functions) matters here. When server code fails, its client library replaces the error text with a generic "Server Error" in production, unless the failure is sent as a `ConvexError` (a special error object designed to carry a message through to the browser). So the plain sentence is sent that way. This follows Convex's documentation. It was exercised on the development backend (the private test copy of the backend) only and is not yet proven in production (the live one the public site uses).
- The key also moved out of the web address of each request and into a header (a labelled field sent alongside the request), on about 20 server requests, because web addresses tend to get written into logs. One-off scripts that run only on Tarik's laptop were left as they were.

During the work one more case proved the point. Nano Banana 3, Google's image model, rejected the app's old image request, because it does not accept a setting called max output tokens. The backup image model silently produced the picture, so it looked like success. We caught it only because the shared caller now logs when a call falls back. The setting was removed, and Nano Banana 3 then answered on the first try.

## What we gave up

- Eight fixed sentences cannot describe every failure. An unusual one shows as "Something went wrong talking to the AI service. Try again." and someone has to read the log.
- A message like "out of credit" tells any visitor about the site's billing state.
- The quiet-log convention only helps if someone looks at the log.

## How we'll know if this was right

- With a deliberately wrong key, the screen shows the "key is missing or not accepted" sentence. This check has not been run yet at the time of writing.
- The next real outage is diagnosed from the screen or one log line, not by probing Google by hand.
- No key appears in any logged web address.

## What actually happened

<!-- Tarik fills this in later, in his own words -->
