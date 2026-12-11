# Site Study Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From a parcel click, show a 3D block of what zoning allows on the main map with live numbers and a pass/fail verdict per zoning limit, for an empty lot, a tear-down, or a kept building.

**Architecture:** Pure functions turn a parcel outline and a few controls into "pieces" (outline + bottom + top + use) and then into numbers and verdicts. A small store holds the study. A thin map module draws the pieces as Mapbox fill-extrusions. A panel replaces the chat column while a study is open. No backend change, no AI call.

**Tech Stack:** Next.js 15, React 19, TypeScript strict, Zustand 5, Mapbox GL JS 3.17, Vitest 4. One new dependency allowed: `polygon-clipping` (polygon intersection).

**Spec:** `docs/superpowers/specs/2026-12-11-site-study-design.md`

**Branch:** `feat/site-study`, local commits per task. Do not push. Do not open a pull request.

## Global Constraints

- **Frontend only.** No file under `apps/web/convex/` changes. Never run any `convex` command. Never call Google or any paid API.
- No three.js. No dependency other than `polygon-clipping` without stopping to ask.
- Before using any `polygon-clipping` or Mapbox GL JS API not already used in this repo, look it up: `npx -y ctx7@latest docs /mapbox/mapbox-gl-js "<question>"` (Mapbox), and resolve `polygon-clipping` with `npx -y ctx7@latest library polygon-clipping "<question>"`. State in the task report what was checked.
- TypeScript strict, no `any`, explicit return types on exports, no mutation of inputs.
- All new code lives under `apps/web/src/lib/site-study/` (pure), `apps/web/src/stores/siteStudyStore.ts`, `apps/web/src/components/site-study/` (UI and map drawing). `HomeContent.tsx` and `ParcelPopup.tsx` change by as few lines as possible.
- All lengths in feet, areas in square feet. Coordinates outside the pure geometry module are `[lng, lat]`.
- Local dev server runs on port 3000 only (the parcel tile host rejects other ports).
- RetroUI neobrutalist styling: `border-2 border-black dark:border-white`, `shadow-[4px_4px_0_0_black]`, sky-500 primary, amber-400 highlight, stone neutrals.
- Exact copy, verbatim:
  - Banner on the panel: `Early estimate, not a zoning determination.`
  - Verdicts: `Within limit`, `Over limit`, `No limit on record`, `Existing condition`
  - Limit provenance labels: `checked`, `draft, not yet checked`, `unchecked`, `edited`
  - Existing-building figures are prefixed `City record says`
  - Unsupported lot: `This lot is too irregular to study automatically yet.`
  - Planned development: `This lot is in a planned development. Its limits are set by a site-specific plan. Type them in to study it.`
  - Historic warning on clear and rebuild: `This lot has a historic designation on record. Demolition needs city approval.`
- Defaults, all editable in the panel: ground floor height 15 ft, upper floor height 10 ft, usable share 0.85, average home 850 sq ft, record-versus-outline mismatch threshold 20%, at most 3 saved options.
- The feature is hidden unless `isSiteStudyEnabled()` is true.
- Tests first: write the test, see it fail, then implement.

## Review Focus

1. **A concave or sliver lot.** Pulling the outline inward can produce a crossed or empty shape. Expected: `insetRing` returns `null` and the panel shows the "too irregular" message, never a broken block. (Task 2)
2. **A limit that is blank.** A district with no height limit must give `No limit on record`, not `Within limit` and not a crash on `undefined`. (Task 4)
3. **A kept building that already exceeds today's limits.** Expected: its rows read `Existing condition`; only added floors can read `Over limit`. (Task 4)
4. **The city record contradicting itself or missing fields** (`NR_STORIES` arrives as the string `"2.0"`, money fields as strings, nulls common). Expected: parsed to numbers or `null`, never `NaN` on screen. (Task 1)
5. **Leaving a study.** Closing must remove every study layer and restore the previous 2D/3D mode and camera, including when the user switches map style mid-study. (Task 7, Task 9)

---

### Task 1: Parcel record

**Files:**
- Create: `apps/web/src/lib/site-study/types.ts`
- Create: `apps/web/src/lib/site-study/parcelRecord.ts`
- Test: `apps/web/src/lib/site-study/__tests__/parcelRecord.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type LngLat = [number, number]
  export interface ParcelRecord {
    taxKey: string; address: string; zoning: string
    lotAreaSqFt: number | null
    outline: LngLat[]            // outer ring, closed, [lng, lat]
    existing: { storeys: number | null; buildingAreaSqFt: number | null; yearBuilt: number | null; units: number | null }
    isCornerLot: boolean; hasHistoricCode: boolean
    assessedLand: number | null; assessedImprovements: number | null
  }
  export function parseParcelFeature(feature: unknown): ParcelRecord | null
  export function fetchParcelRecord(taxKey: string, fetchImpl?: typeof fetch): Promise<ParcelRecord | null>
  ```
- Source: `GET https://milwaukeemaps.milwaukee.gov/arcgis/rest/services/property/parcels_mprop/MapServer/2/query?where=TAXKEY='<key>'&outFields=TAXKEY,HOUSE_NR_LO,SDIR,STREET,STTYPE,ZONING,LOT_AREA,NR_STORIES,BLDG_AREA,YR_BUILT,NR_UNITS,CORNER_LOT,HIST_CODE,C_A_LAND,C_A_IMPRV&returnGeometry=true&outSR=4326&f=geojson`. Reuse `MILWAUKEE_GIS_BASE_URL` from `src/components/map/layers/layer-config.ts`.

- [ ] **Step 1: Write failing tests** `parseParcelFeature`: (a) the real shape for tax key 3920714110 (`NR_STORIES: "2.0"`, `BLDG_AREA: 64890`, `LOT_AREA: 21600`, `C_A_LAND: "1296000"`, `HIST_CODE: null`, `CORNER_LOT: null`, 5-point ring) parses to `storeys: 2`, `buildingAreaSqFt: 64890`, `assessedLand: 1296000`, `hasHistoricCode: false`, `isCornerLot: false`; (b) `BLDG_AREA: 0` gives `buildingAreaSqFt: null`; (c) a MultiPolygon uses its largest ring; (d) no geometry returns `null`; (e) a tax key containing a quote is rejected by `fetchParcelRecord` before any request (`/^\d{10}$/`).
- [ ] **Step 2: Run** `pnpm vitest run src/lib/site-study/__tests__/parcelRecord.test.ts` — expect FAIL (module missing).
- [ ] **Step 3: Implement** both functions. `fetchParcelRecord` returns `null` on a non-200, a thrown fetch, or zero features, and logs the cause with `console.warn`.
- [ ] **Step 4: Run** the test — expect PASS.
- [ ] **Step 5: Prove the live call.** The service answered a request carrying `Origin: http://localhost:3000` with `Access-Control-Allow-Origin: *` and GeoJSON on 2026-12-11. Run one real `fetchParcelRecord('3920714110')` and paste the parsed result in the report. If it fails, STOP and report; do not add a backend proxy.
- [ ] **Step 6: Commit** `feat: read a parcel's city record for site study`

### Task 2: Geometry in feet

**Files:**
- Create: `apps/web/src/lib/site-study/geometry.ts`
- Test: `apps/web/src/lib/site-study/__tests__/geometry.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Pt = [number, number]                    // feet, local plane, x east, y north
  export interface LocalFrame { origin: LngLat }
  export function frameFor(outline: LngLat[]): LocalFrame               // origin = first vertex
  export function toFeet(frame: LocalFrame, p: LngLat): Pt
  export function toLngLat(frame: LocalFrame, p: Pt): LngLat
  export function ringArea(ring: Pt[]): number                           // always positive
  export function edgesOf(ring: Pt[]): Array<{ index: number; a: Pt; b: Pt; length: number }>
  export function insetRing(ring: Pt[], distancePerEdge: number[]): Pt[] | null
  ```
- `toFeet` uses a flat-earth approximation about the origin (feet per degree latitude 364,567; longitude scaled by `cos(lat)`). `// ponytail: flat-earth is exact enough at lot scale; switch to proj4 (already installed) if a site spans more than a few blocks.`
- `insetRing` moves each edge inward by its own distance and rejoins neighbours at their intersection. It returns `null` when the result is empty, self-crossing, has area under 100 sq ft, or flips orientation. `// ponytail: per-edge offset without a straight-skeleton; concave lots that pinch return null and the UI says so.`

- [ ] **Step 1: Write failing tests:** round-trip `toLngLat(toFeet(p))` within 1e-9 degrees; a 100×200 ft rectangle has `ringArea` 20,000 for either winding; `insetRing` of that rectangle (ring `[[0,0],[100,0],[100,200],[0,200]]`, so edges 0 and 2 are the 100 ft edges) with `[10,5,20,5]` gives a 90×170 rectangle (area 15,300 ±1); inset by `[0,0,0,0]` returns the same area; inset by 60 on every edge of a 100×200 returns `null`; a thin triangle (base 30, height 200) inset by 10 returns a ring of about 240 sq ft, and inset by 14 returns `null`; an L-shaped concave lot inset by 5 returns a ring whose area is smaller than the original and positive.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: lot geometry in feet with per-edge inset`

### Task 3: Shapes and pieces

**Files:**
- Modify: `apps/web/package.json` (add `polygon-clipping`)
- Create: `apps/web/src/lib/site-study/pieces.ts`
- Test: `apps/web/src/lib/site-study/__tests__/pieces.test.ts`

**Interfaces:**
- Consumes: `Pt`, `insetRing`, `ringArea`, `edgesOf` (Task 2).
- Produces:
  ```ts
  export type ShapeKind = 'full' | 'bar' | 'L' | 'U' | 'courtyard' | 'podiumTower'
  export type Use = 'homes' | 'retail' | 'office'
  export type StartKind = 'empty' | 'clear' | 'keep'
  export interface Piece {
    rings: Pt[][]            // outer ring first, then holes
    base: number; top: number // feet above ground
    floors: number
    use: Use
    origin: 'existing' | 'new'
  }
  export interface Controls {
    start: StartKind; shape: ShapeKind
    storeys: number; groundUse: Use
    depthFt: number                    // bar, L, U, courtyard wing depth
    stepBack: { aboveFloor: number; distanceFt: number } | null
    groundFloorFt: number; upperFloorFt: number
    frontEdges: number[]               // indexes into the lot ring
    existing: { storeys: number; areaSqFt: number } | null   // used when start === 'keep'
  }
  export interface Setbacks { front: number; side: number; rear: number }
  export function buildableRing(lot: Pt[], setbacks: Setbacks, frontEdges: number[]): Pt[] | null
  export function guessFrontEdges(lot: Pt[], isCornerLot: boolean): number[]
  export function buildPieces(lot: Pt[], buildable: Pt[], controls: Controls): Piece[]
  export function envelopePiece(buildable: Pt[], maxHeightFt: number | null): Piece | null
  ```
- Rules: the rear edge is the one most nearly opposite the first front edge; every other edge is a side. `guessFrontEdges` returns the shortest main edge (at least 30% of the longest) for an interior lot, plus its longer neighbouring main edge for a corner lot. `// ponytail: narrowest-main-edge guess (frontage is usually the narrow side); the panel's Street side button moves it. Replace with a nearest-street lookup if guesses are often wrong.`
- Shape templates are built in the buildable area's oriented bounding rectangle (long axis along the first front edge) and intersected with the buildable ring using `polygon-clipping`. `bar` = a strip `depthFt` deep along the front; `L` = front strip plus one side strip; `U` = front plus both sides; `courtyard` = the buildable ring with a hole inset by `depthFt`; `podiumTower` = floors 1–2 full area, floors above on a rectangle 60% of the width and depth, centred; `full` = the whole buildable ring.
- Floors: floor 1 uses `groundUse` and `groundFloorFt`; all others are `homes` at `upperFloorFt`. One `Piece` per run of identical outline and use. With `stepBack`, floors above `aboveFloor` use the shape inset by `distanceFt` on front edges only; if that inset is `null`, those floors are dropped.
- `start === 'keep'`: piece 0 is the existing building, `origin: 'existing'`, outline = buildable ring scaled about its centroid so its area equals `existing.areaSqFt / existing.storeys` (capped at the lot area), floors = `existing.storeys`; new floors stack on that same outline with `origin: 'new'`, and `shape` is ignored.

- [ ] **Step 1: Write failing tests** on a 100×200 ft lot with zero setbacks: `full`, 5 storeys → total floor area 100,000 and top height 55; `bar` depth 60 → footprint 6,000 (front edge = a 100 ft edge); `courtyard` depth 40 → outer 20,000 minus hole 20×120; `podiumTower`, 6 storeys → two podium floors at 20,000 and four tower floors at 7,200; `stepBack {aboveFloor: 3, distanceFt: 10}` on `full`, 5 storeys → floors 4–5 are 10 ft shallower from the front; ground floor `retail` produces a separate piece with `use: 'retail'`; `keep` with `{storeys: 2, areaSqFt: 30000}` and `storeys: 4` → first piece `origin: 'existing'`, floors 2, and one `new` piece with floors 2; `buildableRing` with setbacks `{front: 10, side: 5, rear: 20}` on that lot equals the Task 2 rectangle; `envelopePiece(..., null)` returns `null`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Look up `polygon-clipping`** (intersection call shape and ring winding it expects), then implement.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: starter shapes built as stacked pieces`

### Task 4: Numbers and verdicts

**Files:**
- Create: `apps/web/src/lib/site-study/numbers.ts`
- Test: `apps/web/src/lib/site-study/__tests__/numbers.test.ts`

**Interfaces:**
- Consumes: `Piece`, `Pt`, `ringArea`, `edgesOf`.
- Produces:
  ```ts
  export interface Limits {
    maxHeightFt: number | null; maxStoreys: number | null
    maxFar: number | null; maxCoveragePct: number | null
    frontSetbackFt: number | null; sideSetbackFt: number | null; rearSetbackFt: number | null
    note: string | null
  }
  export interface Assumptions { usableShare: number; avgHomeSqFt: number }
  export interface StudyNumbers {
    heightFt: number; storeys: number
    floorAreaSqFt: number; existingFloorAreaSqFt: number; addedFloorAreaSqFt: number
    far: number; coveragePct: number
    setbacksFt: { front: number; side: number; rear: number }
    estimatedHomes: number
  }
  export type Verdict = 'Within limit' | 'Over limit' | 'No limit on record' | 'Existing condition'
  export interface VerdictRow { key: 'height' | 'storeys' | 'far' | 'coverage' | 'front' | 'side' | 'rear'; label: string; yours: number; limit: number | null; unit: string; verdict: Verdict }
  export function studyNumbers(pieces: Piece[], lot: Pt[], lotAreaSqFt: number, frontEdges: number[], a: Assumptions): StudyNumbers
  export function verdictRows(n: StudyNumbers, limits: Limits, hasNewPieces: boolean, existingOnly: Partial<Record<VerdictRow['key'], boolean>>): VerdictRow[]
  export function recordMismatch(recordAreaSqFt: number, outlineAreaSqFt: number, storeys: number): { differs: boolean; ratio: number }
  ```
- Rules: `lotAreaSqFt` comes from the record when present, else `ringArea(lot)`. Height, storeys, FAR and coverage are "over" when above the limit; setbacks are "over" when below it. A row whose breach is caused only by `origin: 'existing'` pieces reads `Existing condition`. `storeys` row appears only when `maxStoreys` is not null; `height` row always appears. `estimatedHomes = floor(homesFloorArea × usableShare ÷ avgHomeSqFt)`. `recordMismatch.differs` when `|record − outline × storeys| ÷ record > 0.2`.

- [ ] **Step 1: Write failing tests:** the Task 3 `full` 5-storey case → FAR 5.0, coverage 100, height 55, homes `floor(80000 × 0.85 ÷ 850) = 80` with retail at ground; every limit `null` → every row `No limit on record`; `maxHeightFt: 50` → height row `Over limit`; `frontSetbackFt: 10` with a 0 ft front → `Over limit`; a kept 6-storey building under `maxStoreys: 4` with no new floors → `Existing condition`; the same with one added floor → `Over limit`; `recordMismatch(64890, 21600, 2)` → `differs: true`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: site study numbers and verdicts`

### Task 5: Zoning limits table

**Files:**
- Create: `apps/web/src/lib/site-study/zoningLimits.ts`
- Test: `apps/web/src/lib/site-study/__tests__/zoningLimits.test.ts`
- Read: `data/zoning-code-pdfs/CH295table.pdf` (repo root; extract text with `pdftotext -layout`) and the district chapters beside it (`CH295-sub5.pdf` residential, `sub6` commercial, `sub7` downtown, `sub8` industrial)

**Interfaces:**
- Consumes: `Limits` (Task 4).
- Produces:
  ```ts
  export type Provenance = 'checked' | 'draft, not yet checked' | 'unchecked' | 'edited'
  export interface LimitsRow extends Limits { code: string; source: string; checkedBy: string | null; checkedOn: string | null }
  export const ZONING_LIMITS: readonly LimitsRow[]
  export const PLANNED_DEVELOPMENT_CODES: readonly string[]   // ['PD']
  export function limitsFor(code: string): { limits: Limits; provenance: Provenance; source: string | null } | 'planned-development' | null
  ```
- Rows required, one each: `RT4, RS6, RT3, RT2, RS5, RS4, LB2, RM1, RS3, RT1, IL1, IM, C9A(A), LB1, RM7, RS2, C9G, RM2, IH, C9F(A)`. `PD` is not a row; `limitsFor('PD')` returns `'planned-development'`.
- Every row has `checkedBy: null`, `checkedOn: null` (provenance `draft, not yet checked`) and a `source` naming the Chapter 295 table or section and page the numbers came from. A value the code does not state as a single number is `null`, with the condition written in `note` in one plain sentence. **Never estimate a value. If the PDF does not give it, it is `null`.**
- `limitsFor` normalises with `trim().toUpperCase()`; an unknown code returns `null`.

- [ ] **Step 1: Write failing tests:** all 20 codes present exactly once; every row has a non-empty `source`; no numeric field is negative or `NaN`; `maxCoveragePct` within 0–100 when set; `limitsFor(' lb2 ')` finds LB2; `limitsFor('PD')` is `'planned-development'`; `limitsFor('ZZ9')` is `null`; every row's provenance is `draft, not yet checked`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Read the PDFs and fill the rows.** In the report, list each row with the page it came from and every field left `null` and why.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: draft zoning limits for the 20 most common districts`

### Task 6: Study store, saved options, release switch

**Files:**
- Create: `apps/web/src/stores/siteStudyStore.ts`
- Create: `apps/web/src/lib/site-study/featureSwitch.ts`
- Modify: `apps/web/src/stores/index.ts` (export)
- Test: `apps/web/src/stores/__tests__/siteStudyStore.test.ts`, `apps/web/src/lib/site-study/__tests__/featureSwitch.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5 types and functions.
- Produces:
  ```ts
  export function isSiteStudyEnabled(): boolean
  // true when localStorage 'mkedev.siteStudy' === 'on'. Visiting any page with ?study=on sets it; ?study=off clears it.
  export interface SavedOption { id: 'A' | 'B' | 'C'; controls: Controls; numbers: StudyNumbers; rows: VerdictRow[] }
  export interface SiteStudyState {
    isOpen: boolean; status: 'idle' | 'loading' | 'ready' | 'irregular' | 'error'
    record: ParcelRecord | null
    controls: Controls; assumptions: Assumptions
    limits: Limits | null; provenance: Provenance | null; limitsSource: string | null
    isPlannedDevelopment: boolean; editedLimitKeys: string[]
    options: SavedOption[]
    open: (taxKey: string) => Promise<void>
    close: () => void
    setControls: (patch: Partial<Controls>) => void
    setAssumptions: (patch: Partial<Assumptions>) => void
    overrideLimit: (key: keyof Limits, value: number | null) => void
    saveOption: () => void
    removeOption: (id: SavedOption['id']) => void
  }
  export const useSiteStudyStore: UseBoundStore<StoreApi<SiteStudyState>>
  export function selectDerived(s: SiteStudyState): { lot: Pt[]; buildable: Pt[] | null; pieces: Piece[]; envelope: Piece | null; numbers: StudyNumbers | null; rows: VerdictRow[] } | null
  ```
- `open` fetches the record, sets `start` to `'keep'` when `existing.buildingAreaSqFt` is a positive number and to `'empty'` otherwise, guesses `frontEdges`, loads limits, and loads saved options from `localStorage['mkedev.siteStudy.options.<taxKey>']`. A limit not in the table leaves `limits` all-`null` with provenance `unchecked`. `saveOption` is a no-op at 3 options. Corrupt stored JSON is discarded, not thrown.

- [ ] **Step 1: Write failing tests:** `?study=on` then a reload without the parameter stays enabled; `?study=off` disables; `open` with a mocked record for 3920714110 ends `ready`, `start: 'keep'`; a record with no outline ends `error`; a lot whose inset is `null` ends `irregular`; `overrideLimit('maxHeightFt', 40)` adds the key to `editedLimitKeys`; saving 4 options keeps 3; options survive a new store instance for the same tax key and do not appear for another; corrupt stored JSON yields an empty list.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: site study store, saved options and release switch`

### Task 7: Drawing on the map

**Files:**
- Create: `apps/web/src/components/site-study/studyFeatures.ts` (pure)
- Create: `apps/web/src/components/site-study/useStudyLayers.ts`
- Test: `apps/web/src/components/site-study/__tests__/studyFeatures.test.ts`

**Interfaces:**
- Consumes: `selectDerived`, `toLngLat`, `useMap()` from `src/contexts/MapContext.tsx` (`map`, `is3DMode`, `setIs3DMode`).
- Produces:
  ```ts
  export function piecesToFeatureCollection(frame: LocalFrame, pieces: Piece[], envelope: Piece | null): GeoJSON.FeatureCollection<GeoJSON.Polygon>
  // properties per feature: { kind: 'envelope' | 'block', base: number, height: number, color: string }  — heights in METRES
  export function frontEdgeLines(frame: LocalFrame, lot: Pt[], frontEdges: number[]): GeoJSON.FeatureCollection<GeoJSON.LineString>
  export const STUDY_COLORS: { homes: string; retail: string; office: string; existing: string; envelope: string }
  export function useStudyLayers(): void
  ```
- `useStudyLayers` owns three sources and their layers, ids prefixed `site-study-`: block fill-extrusions (`fill-extrusion-height: ['get','height']`, `fill-extrusion-base: ['get','base']`, colour from the feature), the envelope as a faint extrusion (opacity 0.15), and the front-edge line. On open it remembers the 2D/3D mode and camera, switches to 3D and eases to the lot at pitch 60. On close it removes every `site-study-` layer and source and restores mode and camera. It re-adds its layers after a `style.load` event. When `start` is `'clear'` or `'keep'`, it hides the basemap's own buildings inside the lot outline.
- Hiding basemap buildings is the one unproven step. Look up the clip layer for the Standard style (`type: 'clip'`, `clip-layer-types`) before writing it. If it does not hide the lot's buildings in this app, leave them visible, note it in the report, and continue.

- [ ] **Step 1: Write failing tests** for the pure functions: one feature per piece plus one for the envelope; a 55 ft top becomes 16.764 m; a courtyard piece yields a polygon with two rings; `existing` pieces take `STUDY_COLORS.existing`; front edge lines have one feature per front edge.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** the pure functions, then the hook.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: draw the site study block on the 3D map`

### Task 8: The study panel

**Files:**
- Create: `apps/web/src/components/site-study/SiteStudyPanel.tsx`
- Create: `apps/web/src/components/site-study/NumbersTable.tsx`
- Create: `apps/web/src/components/site-study/OptionsCompare.tsx`
- Create: `apps/web/src/components/site-study/index.ts`
- Test: `apps/web/src/components/site-study/__tests__/SiteStudyPanel.test.tsx`

**Interfaces:**
- Consumes: `useSiteStudyStore`, `selectDerived`.
- Produces: `export function SiteStudyPanel(): JSX.Element` (reads the store; no props).
- Layout, top to bottom: header (address, district, lot size, "Close study"); the banner; start choice (three buttons: `Empty lot`, `Clear and rebuild`, `Keep and change`); for a lot with a building, a "City record says" line with storeys, building area, year built, each editable, and the mismatch notice when `recordMismatch.differs`; shape buttons (hidden for `Keep and change`); controls (storeys slider 1–40, ground-floor use, a `Street side` button that moves the front edge to the next lot edge (`// ponytail: button, not a tap on the map; add map tapping if people ask`), depth, step-back toggle with two number inputs, floor heights); `NumbersTable` (label, yours, allowed, verdict, with the provenance label and source under it, each limit editable, and the row's `note` when present); floor area and estimated homes with their two assumptions inline; `Save option` and `OptionsCompare`.
- States: `loading` shows a skeleton; `error` shows `Couldn't load this lot's city record. Close the study and try again.`; `irregular` and planned development show the Global Constraints copy. Native inputs (`<input type="range">`, `<input type="number">`, `<select>`), each with a label. Verdict is conveyed by text, not colour alone.

- [ ] **Step 1: Write failing tests** (React Testing Library, store seeded directly): the banner text renders; a seeded over-height study shows `Over limit` on the height row; changing the storeys slider calls `setControls`; `irregular` shows its message and no numbers table; the historic warning shows only for `clear` on a lot with `hasHistoricCode`; a draft row shows `draft, not yet checked` and its source; pressing `Street side` calls `setControls` with a different `frontEdges`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `feat: site study panel`

### Task 9: Wiring and browser proof

**Files:**
- Modify: `apps/web/src/components/map/ParcelPopup.tsx` (one optional prop `onStudy?: (parcel: ParcelData) => void` and one button `Study this site`, rendered only when the prop is passed)
- Modify: `apps/web/src/components/map/MapContainer.tsx` (pass `onParcelStudy` through, beside `onParcelVisualize`)
- Modify: `apps/web/src/app/HomeContent.tsx` (pass `onParcelStudy` only when `isSiteStudyEnabled()`; render `<SiteStudyPanel />` in the `chatPanel` slot while the study is open, the existing chat otherwise; call `useStudyLayers()` from a small child component mounted inside the map provider)
- Test: `apps/web/src/components/map/__tests__/ParcelPopup.study.test.tsx`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Write failing tests:** the popup shows no `Study this site` button without `onStudy`; with it, clicking calls `onStudy` with the parcel.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** the three edits.
- [ ] **Step 4: Run the whole suite and the type check:** `pnpm vitest run` and `pnpm typecheck` — expect all tests pass, 0 type errors.
- [ ] **Step 5: Browser proof** on `http://localhost:3000/?study=on`, with screenshots saved to `~/Desktop/mkedev-site-study/`: (a) without the switch the popup has no study button; (b) 777 N Milwaukee St (tax key 3920714110): study opens, starts as `Keep and change`, shows the mismatch notice; (c) the same lot as `Clear and rebuild`, shape `Podium and tower`, 8 storeys: block visible in 3D, numbers update when storeys change; (d) one vacant residential lot as `Empty lot`; (e) closing restores the chat column and the earlier map view; (f) hand-check one study's floor area and FAR with a calculator and write the arithmetic in the report.
- [ ] **Step 6: Commit** `feat: study a site from the parcel popup, behind a switch`
