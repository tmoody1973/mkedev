import type { OptionSlot } from '@/stores/visualizerStore'

/**
 * "Back to options" is only offered when the picture on screen (or the picture it
 * was refined from) is one of the current run's options. A saved picture opened
 * from the gallery must never lead back to another site's options.
 */
export function canReturnToOptions(options: OptionSlot[], refineSteps: string[]): boolean {
  const done = options.flatMap((o) => (o.status === 'done' ? [o.image] : []))
  return done.length >= 2 && refineSteps.length > 0 && done.includes(refineSteps[0])
}
