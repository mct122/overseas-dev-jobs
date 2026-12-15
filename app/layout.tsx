import type { Metadata } from 'next'
import { Nunito_Sans } from 'next/font/google'
import './globals.css'
import { JaFont } from '@/components/ja-font'
import { Shell } from '@/components/shell'
import { analysisMode } from '@/lib/analyze'
import { LangProvider } from '@/lib/i18n'
import { jobsMode, sourceNote } from '@/lib/jobs'
import { SALARY_SOURCE } from '@/lib/salary'

// One variable file (weights 400–800 in use) for Latin text. Japanese glyphs come from components/ja-font.tsx.
const sans = Nunito_Sans({ subsets: ['latin'], variable: '--font-nunito', display: 'swap' })

const FIRST_VISIT_SCRIPT = `try{if(!JSON.parse(localStorage.getItem('odj.onboarding')||'{}').done)document.documentElement.dataset.onb='todo'}catch(e){document.documentElement.dataset.onb='todo'}`

// The Jobs list in the HTML is ranked for a first visitor (sample profile,
// default filters). When the visitor has their own profile, filters, hidden
// jobs or a link with a query or a job, the list is hidden until the page has
// re-ranked it (components/jobs-view.tsx), so it never visibly reorders.
const LIST_WAIT_SCRIPT = `try{var s=localStorage,l=JSON.parse(s.getItem('odj.list')||'null');if(location.search||location.hash||s.getItem('odj.profile')||s.getItem('odj.hidden')||(l&&(l.q!=='developer'||l.where!=='Vancouver'||l.remote||+l.min||l.sort!=='match'||l.view!=='all')))document.documentElement.dataset.listWait=''}catch(e){document.documentElement.dataset.listWait=''}`

export const metadata: Metadata = {
  title: 'Overseas Dev Jobs',
  description: 'Vancouver developer jobs, summarised and ranked against my resume',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Before first paint: mark a first visit, so the prerendered guide shows at once (and never flashes for returning visitors). */}
        <script dangerouslySetInnerHTML={{ __html: FIRST_VISIT_SCRIPT + ';' + LIST_WAIT_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">
        <LangProvider>
          <JaFont />
          <Shell
            initialModes={{ jobs: jobsMode(process.env), analysis: analysisMode(process.env) }}
            salarySource={{ url: SALARY_SOURCE.url, period: SALARY_SOURCE.period }}
            jobSource={sourceNote(process.env)}
          >
            {children}
          </Shell>
        </LangProvider>
      </body>
    </html>
  )
}
