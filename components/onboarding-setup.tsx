'use client'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { SKILLS, type SkillCategory } from '@/lib/skills'
import { useProfile } from '@/lib/store'

const CATEGORIES: SkillCategory[] = ['language', 'framework', 'cloud', 'data', 'ai', 'practice']

const field = 'mt-1 w-full rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 focus:border-accent focus:outline-none'

/**
 * Steps 2 and 3 of the first-visit guide: experience and settings, then
 * skills. Every change is saved to the profile at once.
 */
export default function OnboardingSetup({ step }: { step: number }) {
  const { t } = useLang()
  const [profile, setProfile] = useProfile()
  const has = new Set(profile.skills)
  const toggleSkill = (name: string) =>
    setProfile((p) => ({ ...p, skills: p.skills.includes(name) ? p.skills.filter((s) => s !== name) : [...p.skills, name] }))

  return (
    <>
      {step === 1 && (
        <div className="mt-3 space-y-4">
          <p className="text-[15px] text-soft">{t('onb.body2')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold text-soft">
              {t('profile.years')}
              <input
                type="number"
                min={0}
                max={40}
                inputMode="numeric"
                value={profile.yearsExperience}
                onChange={(e) => setProfile((p) => ({ ...p, yearsExperience: Math.max(0, Math.min(40, Number(e.target.value) || 0)) }))}
                className={field}
                data-testid="onb-years"
              />
            </label>
            <label className="block text-sm font-bold text-soft">
              {t('profile.minSalary')}
              <input
                type="number"
                min={0}
                step={5000}
                inputMode="numeric"
                value={profile.minSalary ?? ''}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  setProfile((p) => ({ ...p, minSalary: e.target.value === '' || !(n > 0) ? null : Math.min(500_000, Math.round(n)) }))
                }}
                className={field}
              />
            </label>
          </div>
          {(
            [
              ['openToRemote', 'profile.remote'],
              ['openToSenior', 'profile.openToSenior'],
              ['citizenOrPR', 'profile.citizen'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-start gap-2 text-sm text-soft">
              <input
                type="checkbox"
                checked={profile[k]}
                onChange={(e) => setProfile((p) => ({ ...p, [k]: e.target.checked }))}
                className="mt-0.5 accent-[#1f4bff]"
              />
              {t(label)}
            </label>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="mt-3 space-y-4">
          <p className="text-[15px] text-soft">{t('onb.body3')}</p>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-bold text-dim tabular-nums" aria-live="polite">
              {t('onb.selected', { n: profile.skills.length })}
            </span>
            <button type="button" onClick={() => setProfile((p) => ({ ...p, skills: [] }))} className="text-soft underline hover:text-fg">
              {t('onb.clearSkills')}
            </button>
            <button type="button" onClick={() => setProfile((p) => ({ ...p, skills: DEFAULT_PROFILE.skills }))} className="text-soft underline hover:text-fg">
              {t('onb.sampleSkills')}
            </button>
          </div>
          <div className="space-y-3" data-testid="onb-skills">
            {CATEGORIES.map((cat) => (
              <fieldset key={cat}>
                <legend className="mb-1.5 text-sm font-bold text-soft">{t(`cat.${cat}` as DictKey)}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {SKILLS.filter((s) => s.category === cat).map((s) => {
                    const on = has.has(s.name)
                    return (
                      <button
                        key={s.name}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleSkill(s.name)}
                        className={`rounded-full border px-2.5 py-0.5 text-sm font-semibold transition-colors ${on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong/60 text-soft hover:border-accent'}`}
                      >
                        {s.name}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
