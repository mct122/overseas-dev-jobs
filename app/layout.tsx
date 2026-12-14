import type { Metadata } from 'next'
import { DM_Mono, Inter_Tight } from 'next/font/google'
import './globals.css'
import { MotionProvider } from '@/components/motion-provider'
import { Shell } from '@/components/shell'
import { analysisMode } from '@/lib/analyze'
import { LangProvider } from '@/lib/i18n'
import { jobsMode } from '@/lib/jobs'

const sans = Inter_Tight({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-inter-tight' })
const mono = DM_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-dm-mono' })

export const metadata: Metadata = {
  title: 'Overseas Dev Jobs',
  description: 'Vancouver developer jobs, summarised and ranked against my resume',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <LangProvider>
          <MotionProvider>
            <Shell initialModes={{ jobs: jobsMode(process.env), analysis: analysisMode(process.env) }}>{children}</Shell>
          </MotionProvider>
        </LangProvider>
      </body>
    </html>
  )
}
