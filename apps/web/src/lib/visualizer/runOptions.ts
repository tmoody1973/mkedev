import { aiErrorMessage } from '@/lib/aiErrorMessage'
import type { OptionSlot } from '@/stores/visualizerStore'

/**
 * Starts `count` generate calls at once and reports each slot the moment it settles.
 * Resolves when every call has settled. Never rejects.
 */
export async function runOptions(
  count: number,
  generateOne: (variation: number) => Promise<string | null>,
  onSlot: (index: number, slot: OptionSlot) => void,
): Promise<void> {
  await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      try {
        const image = await generateOne(index)
        onSlot(
          index,
          image
            ? { status: 'done', image }
            : { status: 'failed', message: 'No image came back. Try again.' },
        )
      } catch (err) {
        console.error('Option generation error:', err)
        onSlot(index, { status: 'failed', message: aiErrorMessage(err) })
      }
    }),
  )
}
