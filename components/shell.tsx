import Link from 'next/link'
import type { ReactNode } from 'react'
import type { SourceNote } from '@/lib/jobs'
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
export function Shell({
  children,
  initialModes = null,
  salarySource,
  jobSource,
}: {
  children: ReactNode
  initialModes?: Modes | null
  salarySource: SalarySource
  /** Where the listed jobs come from: fictional samples in the demo; Adzuna is credited only when its results can appear. */
  jobSource: SourceNote
}) {
  const modes = initialModes

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <a
        data-modal-inert=""
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-panel focus:px-4 focus:py-2 focus:font-bold focus:text-accent focus:shadow-card"
      >
        <T k="a11y.skip" />
      </a>
      <aside data-modal-inert="" data-rail="" className="flex shrink-0 flex-col bg-rail text-white md:sticky md:top-0 md:h-screen md:w-60">
        <div className="px-6 pt-5 pb-3 md:pt-7 md:pb-6">
          <Link href="/" className="text-xl font-extrabold leading-tight">
            <T k="app.name" />
          </Link>
        </div>
        <NavLinks />
        <div className="mt-auto hidden space-y-2 px-6 pb-6 text-xs text-on-rail-soft md:block">
          <p className="font-bold text-white"><T k="footer.sources" /></p>
          {jobSource.kind === 'demo' ? (
            <p data-testid="jobs-source">
              <T k="footer.demoJobs" />
            </p>
          ) : (
            <>
              {jobSource.boards.length > 0 && (
                <p data-testid="jobs-source">
                  <T k="footer.boards" vars={{ names: jobSource.boards.join(', ') }} />
                </p>
              )}
              {jobSource.adzuna && (
                <div className="flex items-center gap-2">
                  <span><T k="footer.adzuna" /></span>
                  <AdzunaBadge />
                </div>
              )}
            </>
          )}
          <p>
            <a href={salarySource.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/50 hover:text-white">
              <T k="footer.jobbank" vars={{ period: salarySource.period }} />
            </a>
          </p>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        <div data-modal-inert="" className="flex items-center justify-between gap-4 px-5 pt-5 md:px-10">
          <p className="text-xs" data-testid="mode-banner">
            {modes ? (
              <span className="inline-flex items-center rounded-full bg-panel px-3 py-1 font-bold text-accent shadow-card">
                <T k={modes.jobs === 'demo' ? 'demo.badge' : 'live.badge'} />
                <span className="sr-only">
                  {' – '}
                  <T k={modes.jobs === 'demo' ? 'demo.banner' : 'live.banner'} />
                </span>
              </span>
            ) : (
              ' '
            )}
          </p>
          <LanguageToggle />
        </div>
        {children}
      </main>
    </div>
  )
}
