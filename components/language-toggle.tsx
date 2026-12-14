'use client'
import { useLang } from '@/lib/i18n'
import type { Lang } from '@/lib/i18n-core'

const OPTIONS: { value: Lang; label: string; title: string }[] = [
  { value: 'en', label: 'EN', title: 'English' },
  { value: 'ja', label: '日本語', title: '日本語' },
]

/** Segmented EN / 日本語 switch, remembered in localStorage. */
export function LanguageToggle() {
  const { lang, setLang } = useLang()
  return (
    <div role="radiogroup" aria-label="Language" data-testid="language-toggle" className="inline-flex rounded-full border border-line bg-panel p-0.5 text-sm">
      {OPTIONS.map((o) => {
        const active = lang === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            data-lang={o.value}
            lang={o.value}
            onClick={() => setLang(o.value)}
            className={`whitespace-nowrap rounded-full px-3 py-1 font-medium transition-colors ${active ? 'bg-accent text-on-accent' : 'text-soft hover:text-fg'}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
