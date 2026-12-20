/** Placeholder put where the number goes, to find the words around it in a translated sentence. */
export const COUNT_SLOT = '\u0001'

/** "{n} jobs" rendered with COUNT_SLOT -> the text before and after the number. */
export function countAffixes(withSlot: string): [string, string] {
  const at = withSlot.indexOf(COUNT_SLOT)
  return at < 0 ? [withSlot, ''] : [withSlot.slice(0, at), withSlot.slice(at + COUNT_SLOT.length)]
}
