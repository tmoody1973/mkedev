# 007: What fits before what it looks like

**Date:** 2026-12-11

## Decision

The next phase builds a site study first (a 3D block and live numbers worked out by code), then painted views of that block, then a basic pro forma and a one-page sheet.

## Why this came up

After Phase 2 the visualizer could make a convincing picture of a building on a site. It could not say whether that building was allowed, how big it could be, or how many homes it held. Research that morning showed two things. The image model can be steered by zoning numbers written into its instructions but cannot be trusted to measure. And the products developers pay for (TestFit, Giraffe, Architechtures) all start from a shape and its numbers, with a picture last or not at all.

If we got the order wrong, we would keep polishing pictures that a developer could not trust, and build the money numbers on a shape that did not exist yet.

## Options

1. **Better starting pictures, then a sheet, then "what fits".** The order agreed earlier the same morning. Cost: the pictures stay untethered from zoning for two more builds, and the sheet would present numbers we could not yet calculate.
2. **Site study, then painted views, then pro forma and sheet.** Cost: the first build has no AI in it at all, so it is the least showy thing to demo, and it depends on a table of zoning limits that a person has to check by hand.
3. **Everything at once, as one "feasibility studio".** Cost: months before anything ships, and no way to learn from a first slice.

## What we chose and why

Option 2. Tarik made the call, choosing the order by the moment each build serves: a developer deciding alone whether a lot is worth chasing, then asking for support with pictures, then asking for money with numbers.

Claude recommended the same order for a technical reason: each later build consumes the one before. Painted views paint the block from the site study, and cost and income are calculated from its floor area.

Tarik also chose where the study lives: a studio mode on the main map, rather than inside the existing visualizer window or driven by chat.

## What we gave up

- The earlier plan to fix starting pictures first. Street View captures stay small and aimed north for now.
- A flashy first demo. Build one is arithmetic and a 3D box.
- Simplicity in the main page. Studio mode touches the largest file in the app.

## How we'll know if this was right

- A developer can go from parcel click to a pass or fail table in under ten minutes without help.
- The numbers for one real lot match a hand calculation.
- Build two can paint the block without the site study being reworked.
- At least the 20 most common zoning districts (96% of Milwaukee parcels) have limits a person has signed off.

## What actually happened

