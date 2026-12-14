'use client'
import dynamic from 'next/dynamic'
import { useLang } from '@/lib/i18n'

// Noto Sans JP is large, so its @font-face rules are a separate chunk, loaded
// only once Japanese is chosen; an English visitor downloads none of it.
const JaFontFace = dynamic(() => import('./ja-font-face'), { ssr: false })

export function JaFont() {
  const { lang } = useLang()
  return lang === 'ja' ? <JaFontFace /> : null
}
