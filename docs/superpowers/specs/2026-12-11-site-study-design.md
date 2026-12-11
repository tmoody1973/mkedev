# Site Study: design

**Date:** 2026-12-11
**Status:** approach and release switch approved by Tarik, 2026-12-11
**Build 1 of 3.** Build 2 is painted views of the block (street level first). Build 3 is a basic pro forma and a one-page sheet. Each gets its own design.

## Intent

A small developer clicks a Milwaukee parcel and, within ten minutes at their desk, knows whether the lot is worth chasing: how big they could build, roughly how many homes, and whether zoning allows it. Today the app can only make a picture of a site. It cannot say what fits.

The person this is for is the developer in `agent-os/product/mission.md`: a small firm, no architect on retainer yet, no $15,000-a-year feasibility software.

## Goals

- From a parcel click to a 3D block and a table of numbers with no typing.
- Every number computed by code from the shape. No AI call anywhere in this build.
- Each number shown next to the zoning limit it is tested against, with a plain verdict.
- Works for an empty lot, a tear-down, and a building that is kept and added to.
- The developer can save two or three options and compare them.

## Non-goals (this build)

Unit layouts, parking layouts, cost or income numbers, painted pictures, street-level views, drawing a shape freehand, extensions to the side or rear of a kept building, driving the study by chat or voice, saving studies to an account, a phone layout.

## Anti-goals

- **It must never read as a zoning approval.** Every screen carries "early estimate, not a zoning determination".
- **A legal old building must never show as failing.** Existing conditions are labelled, not judged.
- **No silent guesses.** A limit we have not checked says so. A number built on a guess says which guess.

## Constraints

- **Frontend only.** No change to the backend, so nothing is pushed to the live backend and nothing costs money per use.
- Uses the map library already installed (Mapbox GL JS 3.17). No three.js in this build.
- Neobrutalist RetroUI styling, as in the rest of the app.
- Additive: the existing chat, visualizer and map behaviour stay as they are.

## Approaches considered

**Where the study lives.** Tarik chose option 1.

1. **Studio mode on the main map (chosen).** The map is the workspace; a study panel replaces the chat column while a site is being studied. The block sits among the real neighbouring buildings. Cost: it touches `HomeContent.tsx`, the largest file in the app (about 1,600 lines).
2. Inside today's visualizer window. Least disruption, but that window is built around a flat picture, so the 3D block would live in a small second map.
3. Chat-first. Best showcase for the voice-first idea, but slower and less precise than sliders, and every change would cost an AI call. A candidate layer on top of option 1 later.

**Build order.** Tarik chose: site study, then painted views, then pro forma and sheet. Each later build consumes this one's output: views paint this block, and cost and income are computed from this floor area.

## How it works

### Entering and leaving

The parcel popup gains a "Study this site" button. Pressing it switches the map to its 3D view, tilts and centres on the lot, and swaps the chat column for the study panel. "Close study" restores the chat column and the previous map view. The chat conversation is untouched.

### Starting point

The panel first asks what the study starts from. The default is chosen from the city's parcel record: a building area above zero suggests there is a building.

| Start | Map | Numbers |
|---|---|---|
| Empty lot | New block on bare ground | Everything counts as new |
| Clear and rebuild | Existing building hidden, new block in its place | As empty, plus a line stating what is removed (area, storeys, year built) |
| Keep and change | Existing building loaded as the starting block | Existing and added shown separately |

Keep and change is deliberately simple in this build: add storeys on top, and change the ground-floor use.

If the lot has a historic code on record, clear and rebuild shows a warning that demolition needs city approval.

### What the city record gives us

The parcel layer (`property/parcels_mprop`, layer 2, on `milwaukeemaps.milwaukee.gov`) carries, among 99 fields: `LOT_AREA`, `ZONING`, `NR_STORIES`, `BLDG_AREA`, `YR_BUILT`, `NR_UNITS`, `CORNER_LOT`, `HIST_CODE`, `RAZE_STATUS`, `C_A_LAND`, `C_A_IMPRV`. The parcel outline comes from the same record.

The record is not always self-consistent. The test parcel (tax key 3920714110) lists 2 storeys and 64,890 sq ft of building on a 21,600 sq ft lot, which cannot both be true. So existing-building figures are shown as "city record says" and are editable.

### The shape

A building is a stack of pieces. Each piece is an outline with a bottom height and a top height.

1. **Buildable area:** the lot outline pulled inward by the setbacks.
2. **Starter shape**, cut to fit the buildable area: full area, bar, L, U, courtyard, podium and tower.
3. **Controls:** storeys, ground-floor use (homes, retail, office), building depth for bar, L and U, and one step-back (upper floors pulled in above a chosen floor).

The map draws a faint box for the most zoning allows, and inside it the developer's block as stacked floor slabs coloured by use. Added floors on a kept building use a different colour from kept floors.

Front, side and rear setbacks need to know which lot edge faces the street. The study guesses and marks the edge on the map; the developer can move it to another edge with a button in the panel. Corner lots have two street edges.

### The numbers

| Number | How it is worked out |
|---|---|
| Height, storeys | From the pieces. Floor heights default to 15 ft at ground, 10 ft above, editable |
| Floor area | Each piece's outline area times its floors |
| Floor area ratio | Floor area divided by lot area |
| Lot coverage | Ground footprint divided by lot area |
| Setbacks | Measured from the block to each lot edge |
| Estimated homes | Residential floor area × 85% usable ÷ 850 sq ft average. Both figures editable and shown |

Each row shows the developer's figure, the limit, and one of four verdicts: within limit, over limit, no limit on record, existing condition. Changing any control updates every row at once.

### Zoning limits

This is the foundation. The existing lookup returned nothing for the downtown district, so it cannot carry this feature alone.

- A **checked table** kept in the repo holds limits per district, each row with its Chapter 295 section and who checked it and when.
- Milwaukee has 53 district codes on parcels. The 20 most common cover 96% of parcels; 30 cover 99%. Build 1 targets the top 20.
- Claude drafts rows from the Chapter 295 tables with citations. A person signs each row off. An unsigned row shows as "draft, not yet checked".
- A district outside the table falls back to the existing lookup, labelled "unchecked".
- Planned-development districts (code PD, about 5,600 parcels) have site-specific rules. The panel says so and asks for the limits to be typed in.
- Any limit can be overridden for one study. Overridden limits are marked "edited".

### Options

"Save option" keeps the current shape and numbers under a letter. Up to three options show side by side in a small comparison table. They are kept in the browser, not in the account, in this build.

## Calls made after review

A reviewer read this design cold and asked six questions. Five are settled here as Claude's calls. Tarik can overrule any of them. The sixth was Tarik's: **the "Study this site" button starts hidden behind a switch** and is turned on for everyone only after he has tried it on the live site.

1. **A limits row is plain numbers plus a note.** One value each for maximum height in feet, maximum storeys, floor area ratio, lot coverage, and front, side and rear setback, any of which may be blank. Where the code makes a limit depend on something (building type, corner lot, lot width), the row carries a short plain-English note that is shown beside the verdict. No rules engine in this build.
2. **Draft rows ship, labelled.** Build 1 goes out with Claude-drafted rows marked "draft, not yet checked". It does not wait for sign-off.
3. **For a kept building, the city record's building area is the starting figure.** The outline area times storeys is shown beside it as a cross-check. If the two differ by more than 20%, the panel says so and asks which to use.
4. **One parcel, one district.** Combining adjoining lots, and lots that sit in more than one district, are not supported in this build. The panel says so plainly rather than guessing.
5. **Height is tested in whichever unit the code gives.** If a district states both feet and storeys, both are tested and each gets its own row.
6. **Saved options live in the browser's own storage, filed by tax key,** and survive a reload. Clearing browser data removes them.

## Left to the builder

- How the outline is pulled inward and cut to shapes (small geometry helpers; check current docs before adding any).
- How the existing building's outline is obtained: the map's own building shape if one sits on the lot, otherwise a shape scaled from the record's area and storeys.
- How the existing building is hidden. The map library has a clip layer that removes basemap buildings inside a polygon; confirm it behaves in the style we use.
- How the street-facing edge is guessed.
- File layout. New code should live in its own folder and be wired into `HomeContent.tsx` with as few lines as possible.

## First things to prove

1. Pulling the outline inward on an odd-shaped lot (a flag lot, a triangle) gives a sensible shape or a clear "this lot is too irregular" message.
2. The clip layer hides exactly one lot's buildings in 3D view.
3. The map's own building heights around a test site look plausible next to the record's storeys.

## How we will know it works

- Pure calculations (floor area, ratio, coverage, setbacks, verdicts) have tests, written first.
- A browser run on three real lots, one of each starting point, with screenshots.
- A hand check of one study's numbers against a calculator.

## Open risks

- The checked table needs human time. Without it the feature shows mostly "draft" and "unchecked".
- Some real limits do not reduce to one number: build-to lines, minimum heights, glazing rules, design overlays. Build 1 tests only height, floor area ratio, coverage and setbacks, and says so.
- Studio mode changes the main page. A mistake there affects the whole app, so it ships behind its button and leaves the default view alone.
