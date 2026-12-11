/** The one line the zoning panel shows in place of numbers, or null when there is nothing to say. */
export function standardsMessage(input: {
  code: string | undefined
  loading: boolean
  failed: boolean
  hasNumbers: boolean
}): string | null {
  const { code, loading, failed, hasNumbers } = input
  if (!code) return null
  if (loading) return `Looking up ${code} standards…`
  if (hasNumbers) return null
  if (failed) return `Couldn't check the zoning code for ${code}. Close the visualizer and reopen it to try again.`
  return `No dimensional standards found for ${code}.`
}
