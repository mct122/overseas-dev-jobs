'use client'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { SKILLS, type SkillCategory } from '@/lib/skills'
import { useProfile } from '@/lib/store'

const CATEGORIES: SkillCategory[] = ['language', 'framework', 'cloud', 'data', 'ai', 'practice']

export function ProfileView() {
  const { t } = useLang()
  const [profile, setProfile] = useProfile()
  const has = new Set(profile.skills)

  function toggle(name: string) {
    setProfile((p) => ({ ...p, skills: has.has(name) ? p.skills.filter((s) => s !== name) : [...p.skills, name] }))
  }

  return (
    <div className="px-6 pb-16 pt-6 md:px-10">
      <h1 className="cursor-mark text-4xl font-bold tracking-tight md:text-6xl">{t('profile.title')}</h1>
      <p className="mt-3 max-w-2xl text-soft">{t('profile.subtitle')}</p>

      <div className="mt-8 grid max-w-3xl gap-5 sm:grid-cols-[2fr_1fr]">
        <label className="block">
          <span className="font-mono text-xs uppercase tracking-wider text-dim">{t('profile.headline')}</span>
          <input
            value={profile.headline}
            onChange={(e) => setProfile((p) => ({ ...p, headline: e.target.value.slice(0, 120) }))}
            className="mt-1 w-full rounded-xl border border-line bg-panel px-4 py-2.5 focus:border-neon focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="font-mono text-xs uppercase tracking-wider text-dim">{t('profile.years')}</span>
          <input
            type="number"
            min={0}
            max={40}
            value={profile.yearsExperience}
            onChange={(e) => setProfile((p) => ({ ...p, yearsExperience: Math.max(0, Math.min(40, Number(e.target.value) || 0)) }))}
            className="mt-1 w-full rounded-xl border border-line bg-panel px-4 py-2.5 focus:border-neon focus:outline-none"
            data-testid="years"
          />
        </label>
      </div>
      <label className="mt-4 flex items-center gap-2 text-soft">
        <input type="checkbox" checked={profile.openToRemote} onChange={(e) => setProfile((p) => ({ ...p, openToRemote: e.target.checked }))} className="accent-[#c6ff00]" />
        {t('profile.remote')}
      </label>

      <h2 className="mt-10 text-xl font-semibold">{t('profile.skills', { n: profile.skills.length })}</h2>
      <div className="mt-4 space-y-6" data-testid="skill-picker">
        {CATEGORIES.map((cat) => (
          <section key={cat}>
            <h3 className="mb-2 font-mono text-xs uppercase tracking-wider text-dim">{t(`cat.${cat}` as DictKey)}</h3>
            <div className="flex flex-wrap gap-2">
              {SKILLS.filter((s) => s.category === cat).map((s) => {
                const on = has.has(s.name)
                return (
                  <button
                    key={s.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(s.name)}
                    className={`rounded-full border px-3 py-1 text-sm transition-colors ${on ? 'border-neon bg-neon text-ink' : 'border-line-strong text-soft hover:border-neon'}`}
                  >
                    {s.name}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      <button type="button" onClick={() => setProfile(DEFAULT_PROFILE)} className="mt-10 rounded-full border border-line-strong px-4 py-2 text-sm text-soft hover:border-neon hover:text-fg">
        {t('profile.reset')}
      </button>
    </div>
  )
}
