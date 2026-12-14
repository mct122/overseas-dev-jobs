'use client'
import { Noto_Sans_JP } from 'next/font/google'
import { useEffect } from 'react'

// Self-hosted at build time. Google splits the font into many small unicode-range
// files; the browser fetches only those for the characters on screen, and text
// shows at once in the system font until they arrive (display: swap).
const notoJp = Noto_Sans_JP({ preload: false, display: 'swap', weight: 'variable', variable: '--font-noto-jp', fallback: ['Hiragino Sans', 'Yu Gothic UI', 'Meiryo', 'sans-serif'] })

export default function JaFontFace() {
  useEffect(() => {
    document.documentElement.classList.add(notoJp.variable)
  }, [])
  return null
}
