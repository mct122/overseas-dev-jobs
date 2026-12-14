import Link from 'next/link'
import type { ReactNode } from 'react'
import { AdzunaBadge } from './adzuna-badge'
import { LanguageToggle } from './language-toggle'
import { NavLinks } from './nav-links'
import { T } from './t'

export type Modes = { jobs: 'live' | 'demo'; analysis: 'claude' | 'demo' }

type SalarySource = { url: string; period: string }

/**
 * `initialModes` and `salarySource` come from the server render: the banner is
 * there from the first paint (no layout shift, no request after load), and the
 * salary data file stays out of the browser bundle.
 *
 * A server component: the frame is plain HTML, and only the strings (`T`),
 * the navigation and the language switch are hydrated.
 */
export function Shell({ children, initialModes = null, salarySource }: { children: ReactNode; initialModes?: Modes | null; salarySource: SalarySource }) {
  const modes = initialModes

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <a
        data-modal-inert=""
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent"
      >
        <T k="a11y.skip" />
      </a>
      <aside data-modal-inert="" className="flex shrink-0 flex-col border-line bg-rail md:sticky md:top-0 md:h-screen md:w-64 md:border-r">
        <div className="px-6 pt-5 pb-3 md:pt-6 md:pb-4">
          <Link href="/" className="text-xl font-extrabold tracking-tight">
            <T k="app.name" />
          </Link>
          <p className="mt-1 hidden text-sm text-dim sm:block"><T k="app.tagline" /></p>
        </div>
        <NavLinks />
        <div className="mt-auto hidden space-y-3 px-6 pb-6 text-xs text-dim md:block">
          <p className="font-mono uppercase tracking-wider"><T k="footer.sources" /></p>
          <div className="flex items-center gap-2">
            <span><T k="footer.adzuna" /></span>
            <AdzunaBadge />
          </div>
          <p><T k="footer.boards" /></p>
          <p>
            <a href={salarySource.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong hover:text-fg">
              <T k="footer.jobbank" vars={{ period: salarySource.period }} />
            </a>
          </p>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        <div data-modal-inert="" className="flex items-center justify-between gap-4 px-6 pt-5 md:px-10">
          <p className="font-mono text-xs text-dim" data-testid="mode-banner">
            {modes ? <T k={modes.jobs === 'demo' ? 'demo.banner' : 'live.banner'} /> : ' '}
          </p>
          <LanguageToggle />
        </div>
        {children}
      </main>
    </div>
  )
}
