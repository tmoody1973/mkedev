import { runOptions } from '@/lib/visualizer/runOptions'
import type { OptionSlot } from '@/stores/visualizerStore'

interface RunGenerationDeps {
  count: number
  describeMask: () => Promise<string | undefined>
  generate: (variation: number, maskDescription: string | undefined) => Promise<string | null>
  startOptions: (count: number) => number
  setOption: (index: number, slot: OptionSlot, runId: number) => void
  finishOptions: (runId: number) => void
  /** Called (and no tiles created) when the preparation step throws. */
  onPrepareError: (err: unknown) => void
}

/**
 * Prepare (mask description) first; only then create tiles and run the options.
 * Results are tagged with the run id so a stale run can never touch a newer one.
 */
export async function runGeneration(deps: RunGenerationDeps): Promise<void> {
  let maskDescription: string | undefined
  try {
    maskDescription = await deps.describeMask()
  } catch (err) {
    deps.onPrepareError(err)
    return
  }
  const runId = deps.startOptions(deps.count)
  try {
    await runOptions(
      deps.count,
      (variation) => deps.generate(variation, maskDescription),
      (i, slot) => deps.setOption(i, slot, runId),
    )
  } finally {
    deps.finishOptions(runId)
  }
}
