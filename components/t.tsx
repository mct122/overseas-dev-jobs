'use client'
import { useLang } from '@/lib/i18n'
import type { DictKey, Vars } from '@/lib/i18n-core'

/** One translated string, for server components: only this text node is hydrated, not the markup around it. */
export function T({ k, vars }: { k: DictKey; vars?: Vars }) {
  const { t } = useLang()
  return t(k, vars)
}
