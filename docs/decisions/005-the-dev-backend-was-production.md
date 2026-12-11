# 005. The backend labelled "dev" is the live one, so every push to it is treated as a release

## Decision

Until the project has a separate test backend, every change sent to the backend is handled as a production release: additive only, and only after Tarik says yes to that specific push.

## Why this came up

The app's backend runs on Convex (a hosted service that stores the app's data and runs its server-side functions). Convex gives each project deployments, separate running copies of the backend. The usual setup is two: a "dev" copy for experiments and a "prod" copy the public site uses.

While planning Phase 2 we checked which copy the live site, mkedev.vercel.app, actually talks to. It talks to the one labelled dev. There is no second copy. The everyday developer command, the one that feels like "save my work", sends code straight to the backend real visitors are using.

If we got this wrong, an ordinary mid-task save could change or break the live site with no review and no easy way back.

## Options

1. **Create a proper production copy now and move the site to it.** The right long-term shape. But it means copying the data, the stored documents and every secret setting to a new place and repointing the live site, in the middle of a feature build, with a real chance of an outage if any piece is missed.
2. **Keep one backend and treat every push as a release.** No migration. But there is nowhere safe to try backend changes, so discipline has to stand in for a safety net.
3. **Stop backend changes until option 1 is done.** Safest for the live site. It would have stalled Phase 2, most of which is backend work.

## What we chose and why

Option 2, for now. It was a joint call: Claude found the problem and proposed the rules, and Tarik approved them with the Phase 2 plan.

- **Ask first, every time.** Claude asks Tarik before each push to the backend, names the target, and waits. An earlier yes does not cover a later push.
- **Additive only.** New tables and new functions are fine. Changing or removing something the live site already uses is not, because the live site's screens were built against the old shape.
- **Two planned release points** in Phase 2 instead of many small pushes, each followed by a check against the live backend.
- **Never the full release command.** It would do the same thing with less warning.
- **Written down where it will be seen again**, in Claude's project notes, so a future session does not rediscover this the hard way.

## What we gave up

- No safe place to try a backend change. The first time new backend code runs for real, it runs in front of real visitors.
- "Additive only" rules out cleanups and renames, so some awkward old shapes stay.
- The whole arrangement depends on people remembering the rule. A safety net would not.
- Slower work: each release waits on a person.

## How we'll know if this was right

- No visitor-facing breakage is traced to a backend push during Phase 2.
- The first release point (2026-12-10) went out and the live site still answered normally afterwards. Checked: the site returned a normal response, and the new sign-in rule answered as designed.
- A separate production backend exists before Phase 3 adds anything that changes existing data. If Phase 3 starts without one, this decision has overstayed.

## What actually happened

<!-- Tarik fills this in later, in his own words -->
