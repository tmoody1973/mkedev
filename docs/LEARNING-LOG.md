# Learning log

Dated entries. Each answers three questions: what did we expect, what happened, what do we now believe.

## 2026-12-09: Chat broke, and the cause was not the code

**What we expected.** Chat was broken because Google had retired models that the code still named.

**What happened.** Some models had indeed been retired, but that was not why chat failed. The account was out of prepaid credit. After a funded key was added, some features stayed broken because the code read the key under two names. Finding the real cause took direct test calls to Google, because the app's own error said nothing useful.

**What we now believe.**
- When a paid service fails, check billing and credentials before reading code.
- An error message that hides the reason costs more than the outage.
- One name for one secret.
- A backup that silently takes over can hide a broken first choice, so a fallback, a backup model the app switches to, should always leave a trace.

## 2026-12-09: The new image model rejected the old request

**What we expected.** The new image model, Nano Banana 3, would accept the app's old image request unchanged.

**What happened.** It rejected one setting (max output tokens). The backup image model made the picture instead, so the screen looked fine. We only noticed because the shared caller now logs when it falls back.

**What we now believe.** "A picture came back" is not proof the intended model made it. Read which model answered.

## 2026-12-10: The test backend was the live one

**What we expected.** The backend labelled "dev" was a private test copy, so sending work-in-progress code to it was harmless.

**What happened.** The live site turned out to be pointed at that same copy. There was no second one. Every casual save during Phase 1 had been a release to real visitors. Nothing broke, by luck.

**What we now believe.**
- A label is not evidence. Check what the live site actually talks to.
- Until there is a real test copy, a backend change is a release: ask first, and only add, never change.

## 2026-12-10: Review earned its keep on the paths that spend money

**What we expected.** With the tests written first and passing, a second reader for each task would mostly find polish.

**What happened.** Five of the first nine tasks went back for fixes, and every one was a real fault that the passing tests had missed. A cut-off model reply would have shown broken text on the zoning card. Street View could have shown and saved the wrong place. Pictures from an old run could have landed in a new run's tiles and unlocked a second paid batch. A zoning verdict could have stayed on screen against a different picture. One of the five was caused by Claude's own instruction, not the builder's code.

**What we now believe.**
- Tests prove what you thought to ask. A second reader finds what you did not think of, and the gaps cluster around things that arrive late: a slow reply, a closed window, a second click.
- Anything that costs money per click deserves the question "what if this answer arrives after the person has moved on?" before it ships.

## 2026-12-10: The plan's zoning card would never have appeared

**What we expected.** The approved plan's "does this fit the zoning?" card would show for any parcel with a zoning district.

**What happened.** Tarik asked how a developer or homeowner would really use the visualizer. Following that question through the code showed that only the district's short name ever reached it. The height and setback numbers the card compares against were never fetched, so the card would have stayed hidden forever, and the tests would still have passed.

**What we now believe.**
- A plan can be correct task by task and still miss that an input never arrives. Walking one real person's path end to end finds that; a task list does not.
- The image model is an illustrator, not a surveyor. Pictures come from it. Numbers have to come from somewhere that can be checked.

## 2026-12-10: The first real pictures showed what the tests could not

**What we expected.** With every screen tested and reviewed, the first real run would confirm the feature worked.

**What happened.** Everything on screen worked: three options in about half a minute, a refine that changed only the house, a counter that read 0, 4, then 7. But on a street-map capture with no painted area, all three "options" were the same map redrawn as an aerial photograph, labels included. No building appeared. The zoning card looked at the result and said it could not tell, which was the honest answer.

**What we now believe.**
- "It runs" and "it is useful" are separate checks, and only the second needs a real picture and a person looking at it.
- What goes in decides what comes out. A street map is a poor starting picture; a photo or Street View with the site painted is the real use, and the screen should steer people there.
- A check that can say "can't tell" is worth more than one that always has an opinion.

## 2026-12-11: 532 passing tests, and the block was not on the map

**What we expected.** Nine tasks, each written test-first and each checked by a second reviewer, would add up to a working site study. The browser run was meant to be a formality.

**What happened.** The browser run found eight problems the tests had not. The biggest: the 3D block often did not appear until you changed something a second time. The cause was a safety check added in an earlier fix, which asked the map "are you fully loaded?" before drawing. On a busy 3D map the honest answer is usually "no". The tests used a pretend map that always said "yes". The run also showed a lot the city records as 3,446,597,880 sq ft (about 124 square miles), a courtyard that quietly became a solid block, and a residential lot covered edge to edge that the tool flagged only for height. One early "pass" was luck: two clicks in a row happened to trigger the redraw.

**What we now believe.**
- A test proves the code matches the test's picture of the world. A pretend map that always answers "ready" is a picture of a map nobody has.
- A fix for one honesty problem can cause another. The check that hid drawing failures was put there to stop errors being swallowed.
- City data is an input like any other, and it can be wrong by five orders of magnitude. Compare it against something you can measure before printing it as fact.
- "It passed once" is not evidence when the thing being tested depends on timing. Repeat the exact failing steps, with nothing extra.
