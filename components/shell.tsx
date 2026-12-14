'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { AdzunaBadge } from './adzuna-badge'
import { LanguageToggle } from './language-toggle'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { SALARY_SOURCE } from '@/lib/salary'

const NAV: { href: string; key: DictKey }[] = [
  { href: '/', key: 'nav.jobs' },
  { href: '/check', key: 'nav.check' },
  { href: '/tracker', key: 'nav.tracker' },
  { href: '/profile', key: 'nav.profile' },
]

export type Modes = { jobs: 'live' | 'demo'; analysis: 'claude' | 'demo' }

/** `initialModes` comes from the server render, so the banner is there from the first paint (no layout shift). */
export function Shell({ children, initialModes = null }: { children: ReactNode; initialModes?: Modes | null }) {
  const { t } = useLang()
  const pathname = usePathname()
  const [modes, setModes] = useState<Modes | null>(initialModes)

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then(setModes)
      .catch(() => {})
  }, [])

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <a
        data-modal-inert=""
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent"
      >
        {t('a11y.skip')}
      </a>
      <aside data-modal-inert="" className="flex shrink-0 flex-col border-line bg-rail md:sticky md:top-0 md:h-screen md:w-64 md:border-r">
        <div className="px-6 pt-5 pb-3 md:pt-6 md:pb-4">
          <Link href="/" className="text-xl font-extrabold tracking-tight">
            {t('app.name')}
          </Link>
          <p className="mt-1 hidden text-sm text-dim sm:block">{t('app.tagline')}</p>
        </div>
        <nav className="grid grid-cols-4 gap-1 px-3 md:flex md:flex-col" aria-label="Main">
          {NAV.map((n) => {
            const active = n.href === '/' ? pathname === '/' : pathname.startsWith(n.href)
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center justify-center rounded-lg border px-1 py-2 text-center text-[13px] leading-tight transition-colors md:block md:px-4 md:text-left md:text-[15px] ${
                  active ? 'border-line bg-panel text-fg shadow-[inset_3px_0_0_#1f4bff]' : 'border-transparent text-soft hover:bg-panel hover:text-fg'
                }`}
              >
                {t(n.key)}
              </Link>
            )
          })}
        </nav>
        <div className="mt-auto hidden space-y-3 px-6 pb-6 text-xs text-dim md:block">
          <p className="font-mono uppercase tracking-wider">{t('footer.sources')}</p>
          <div className="flex items-center gap-2">
            <span>{t('footer.adzuna')}</span>
            <AdzunaBadge />
          </div>
          <p>{t('footer.boards')}</p>
          <p>
            <a href={SALARY_SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong hover:text-fg">
              {t('footer.jobbank', { period: SALARY_SOURCE.period })}
            </a>
          </p>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        <div data-modal-inert="" className="flex items-center justify-between gap-4 px-6 pt-5 md:px-10">
          <p className="font-mono text-xs text-dim" data-testid="mode-banner">
            {modes ? (modes.jobs === 'demo' ? t('demo.banner') : t('live.banner')) : ' '}
          </p>
          <LanguageToggle />
        </div>
        {children}
      </main>
    </div>
  )
}
