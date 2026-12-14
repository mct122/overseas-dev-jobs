'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'

const NAV: { href: string; key: DictKey }[] = [
  { href: '/', key: 'nav.jobs' },
  { href: '/check', key: 'nav.check' },
  { href: '/tracker', key: 'nav.tracker' },
  { href: '/profile', key: 'nav.profile' },
]

/** The main navigation; the only part of the shell that depends on the current page. */
export function NavLinks() {
  const { t } = useLang()
  const pathname = usePathname()
  return (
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
  )
}
