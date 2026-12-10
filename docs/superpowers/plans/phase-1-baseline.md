# Phase 1 baseline (before any change)

Recorded 2026-12-09 on branch `refresh/phase-1-models`, after `pnpm install` with the existing lockfile (lockfile unchanged). Node/pnpm as installed locally. No env vars set for the build.

Failures below exist before any Phase 1 change. They are baseline, not ours. Nothing was fixed.

| Command | Result | Counts |
|---|---|---|
| `pnpm typecheck` (root, runs `tsc --noEmit` in apps/agents and apps/web) | PASS, exit 0 | 0 errors |
| `pnpm test:run` (run in apps/web; the root has no such script) | FAIL, exit 1 | Test files: 7 failed, 11 passed (18). Tests: 2 failed, 115 passed (117) |
| `pnpm lint` (root, `pnpm -r lint`) | FAIL, exit 1 | 93 problems: 25 errors, 68 warnings |
| `pnpm build` (root script targets apps/web; run from apps/web) | PASS, exit 0 | Next.js 15 compiled and generated 4 static pages; no env vars needed |

## Test failures

- 6 suites fail to load: `integration/foundation-integration`, `map/3DMapIntegration`, `map/LayerPanel`, `map/MapContainer`, `shell/AppShell`, `shell/Header3D`. Causes seen:
  - `No "HOMES_LAYER_CONFIG" export is defined on the "@/components/map/layers" mock` (stale vi.mock, 2 suites).
  - `Failed to resolve import "@convex/_generated/api"` from `src/components/map/layers/useHomesLayer.ts` (1) and `src/hooks/useVoiceSession.ts` (2). The `convex/_generated` folder is absent until a Convex codegen runs; not run here (no Convex access).
- 2 tests fail in `src/__tests__/chat/ChatPanel.test.tsx` (lines ~219-221): `getByRole('status')` finds multiple elements (Loading State, Accessibility).

## Lint errors (25), by file

- `convex/commercialProperties.ts:43` prefer-const
- `src/__tests__/integration/foundation-integration.test.tsx:387` reassign outside component/hook
- `src/app/ClientProviders.tsx:36`, `src/components/user-menu.tsx:23` setState synchronously in effect
- `src/components/copilot/ComplianceReportCard.tsx:48` no-empty-object-type
- `src/components/map/layers/use{CommercialProperties,DevelopmentSites,Homes,VacantLots}Layer.ts:71-72` refs accessed during render (2 each, 8 total)
- `src/components/ui/PDFViewerModal.tsx:60,63,67,70` variable used before declared (4)
- `src/components/visualizer/VisualizerCanvas.tsx:357` refs during render
- `src/contexts/MapContext.tsx:415,449` refs during render (2)
- `src/hooks/useVoiceSession.ts:648,794` no-explicit-any
- `src/lib/mapbox/mapbox-tools.ts:133,183,247` no-explicit-any

The other 68 are warnings (unused vars, unused eslint-disable directives).

## Result (2026-12-09, end of Phase 1 tasks)

Measured from `apps/web` on branch `refresh/phase-1-models`. Note: `pnpm typecheck` was run in `apps/web` only (the baseline ran it from the root, which also covers `apps/agents`).

| Command | Baseline | Now |
|---|---|---|
| typecheck | PASS, 0 errors | PASS, exit 0, 0 errors |
| test:run | FAIL: 115 of 117 tests passed, 6 suites did not load (7 files failed) | PASS, exit 0: 22 of 22 files, 185 of 185 tests |
| lint | FAIL: 25 errors, 68 warnings | FAIL, exit 1: 25 errors, 67 warnings (lint was left out of scope and out of CI) |
| build | PASS | PASS, exit 0, 4 static pages |

Live checks done so far, all against the development backend: chat on Neon answered from the command line; Nano Banana 3 produced images; site analysis answered on Neon; two read-only background calls succeeded.

Checks NOT yet done: document analysis with a real PDF; the wrong-key message on screen; anything in a browser; the CI workflow running on GitHub; production.
