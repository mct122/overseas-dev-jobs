'use client'
import NumberFlow from '@number-flow/react'
import { useStill } from './motion-provider'
import { COUNT_SLOT, countAffixes } from '@/lib/count-text'

// A translated count ("12 jobs", "すべて（12）") whose changed digits roll into
// place when a filter or a save changes it. The plain sentence sits in a
// visually hidden span, so screen readers, the accessible name of a button and
// text search read it once; the rolling copy is decoration. Until the motion
// code has loaded, or with reduced motion, the plain sentence is shown as is.

export function CountFlow({
  n,
  render,
  locale,
}: {
  /** The number, or null while it is not known yet (the sentence is shown as text). */
  n: number | null
  /** The translated sentence for a value ("{n} jobs" with n filled in). */
  render: (n: number | string) => string
  locale: string
}) {
  const still = useStill()
  const text = render(n ?? '…')
  if (n === null || still) return <>{text}</>
  const [prefix, suffix] = countAffixes(render(COUNT_SLOT))
  return (
    <>
      <NumberFlow aria-hidden="true" value={n} prefix={prefix} suffix={suffix} locales={locale} willChange={false} />
      <span className="sr-only">{text}</span>
    </>
  )
}
