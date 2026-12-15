'use client'
import Link from 'next/link'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { scoreJob } from '@/lib/match'
import { rankingAgreement } from '@/lib/preferences'
import { DEFAULT_PROFILE, minSalaryFromInput } from '@/lib/profile'
import { SKILLS, type SkillCategory } from '@/lib/skills'
import { useState } from 'react'
import { ResumeImport } from './resume-import'
import { clearPersonalData, usePrefs, useProfile } from '@/lib/store'

const CATEGORIES: SkillCategory[] = ['language', 'framework', 'cloud', 'data', 'ai', 'practice']

export function ProfileView() {
  const { t } = useLang()
  const [profile, setProfile] = useProfile()
  const has = new Set(profile.skills)
  const [prefs, setPrefs] = usePrefs()
  const agreement = rankingAgreement(
    Object.values(prefs).map((p) => ({ title: p.job.title, pref: p.pref, score: scoreJob(p.job, profile).score })),
  )

  const [confirming, setConfirming] = useState(false)
  const [cleared, setCleared] = useState(false)

  function toggle(name: string) {
    setProfile((p) => ({ ...p, skills: has.has(name) ? p.skills.filter((s) => s !== name) : [...p.skills, name] }))
  }

  return (
    <div className="px-6 pb-16 pt-6 md:px-10">
      <h1 className="text-3xl font-extrabold md:text-4xl">{t('profile.title')}</h1>
      <p className="mt-2 max-w-2xl text-soft">{t('profile.subtitle')}</p>

      <ResumeImport />

      <div className="mt-8 grid max-w-3xl gap-5 sm:grid-cols-[2fr_1fr]">
        <label className="block">
          <span className="block text-sm font-bold text-soft">{t('profile.headline')}</span>
          <input
            value={profile.headline}
            onChange={(e) => setProfile((p) => ({ ...p, headline: e.target.value.slice(0, 120) }))}
            className="mt-1 w-full rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 focus:border-accent focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="block text-sm font-bold text-soft">{t('profile.years')}</span>
          <input
            type="number"
            min={0}
            max={40}
            value={profile.yearsExperience}
            onChange={(e) => setProfile((p) => ({ ...p, yearsExperience: Math.max(0, Math.min(40, Number(e.target.value) || 0)) }))}
            className="mt-1 w-full rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 focus:border-accent focus:outline-none"
            data-testid="years"
          />
        </label>
      </div>
      <label className="mt-5 block max-w-3xl">
        <span className="block text-sm font-bold text-soft">{t('profile.minSalary')}</span>
        <input
          type="number"
          min={0}
          step={5000}
          inputMode="numeric"
          value={profile.minSalary ?? ''}
          onChange={(e) => setProfile((p) => ({ ...p, minSalary: minSalaryFromInput(e.target.value) }))}
          className="mt-1 w-full max-w-xs rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 focus:border-accent focus:outline-none"
          data-testid="min-salary"
        />
        <span className="mt-1 block text-xs text-dim">{t('profile.minSalaryHint')}</span>
      </label>
      <label className="mt-4 flex items-center gap-2 text-soft">
        <input type="checkbox" checked={profile.openToRemote} onChange={(e) => setProfile((p) => ({ ...p, openToRemote: e.target.checked }))} className="accent-[#1f4bff]" />
        {t('profile.remote')}
      </label>
      <label className="mt-2 flex items-center gap-2 text-soft">
        <input type="checkbox" checked={profile.citizenOrPR} onChange={(e) => setProfile((p) => ({ ...p, citizenOrPR: e.target.checked }))} className="accent-[#1f4bff]" data-testid="citizen" />
        {t('profile.citizen')}
      </label>
      <label className="mt-2 flex items-center gap-2 text-soft">
        <input type="checkbox" checked={profile.openToSenior} onChange={(e) => setProfile((p) => ({ ...p, openToSenior: e.target.checked }))} className="accent-[#1f4bff]" data-testid="open-to-senior" />
        {t('profile.openToSenior')}
      </label>

      <section className="mt-8 max-w-3xl rounded-card bg-panel p-5 shadow-card md:p-6" data-testid="ranking-check">
        <h2 className="text-lg font-extrabold">{t('profile.check')}</h2>
        <p className="mt-1 text-sm text-soft">{t('profile.checkHint')}</p>
        {agreement.ratio === null ? (
          <p className="mt-3 text-sm text-dim">{t('profile.checkEmpty')}</p>
        ) : (
          <>
            <p className="mt-3 text-2xl font-extrabold text-accent tabular-nums" data-testid="agreement">
              {t('profile.checkResult', { pct: Math.round(agreement.ratio * 100), yes: agreement.yes, no: agreement.no })}
            </p>
            <ul className="mt-2 space-y-1 text-sm text-warn">
              {agreement.misordered.map((m) => (
                <li key={`${m.yes}|${m.no}`}>{t('profile.checkMiss', { yes: m.yes, no: m.no })}</li>
              ))}
            </ul>
          </>
        )}
        {agreement.yes + agreement.no > 0 && (
          <button type="button" onClick={() => setPrefs({})} className="mt-3 text-sm font-semibold text-dim underline hover:text-fg">
            {t('profile.checkClear')}
          </button>
        )}
        <Link href="/label" className="mt-3 block text-sm font-bold text-accent underline hover:text-accent-hover" data-testid="blind-link">
          {t('profile.checkBlind')}
        </Link>
      </section>

      <h2 className="mt-8 text-xl font-extrabold">{t('profile.skills', { n: profile.skills.length })}</h2>
      <div className="mt-4 space-y-6" data-testid="skill-picker">
        {CATEGORIES.map((cat) => (
          <section key={cat}>
            <h3 className="mb-2 text-sm font-bold text-soft">{t(`cat.${cat}` as DictKey)}</h3>
            <div className="flex flex-wrap gap-2">
              {SKILLS.filter((s) => s.category === cat).map((s) => {
                const on = has.has(s.name)
                return (
                  <button
                    key={s.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(s.name)}
                    className={`rounded-full border px-3 py-1 text-sm font-semibold transition-colors ${on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong/60 bg-panel text-soft hover:border-accent'}`}
                  >
                    {s.name}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      <button type="button" onClick={() => setProfile(DEFAULT_PROFILE)} className="mt-8 rounded-full border-2 border-line-strong bg-panel px-5 py-2 text-sm font-bold text-soft hover:border-accent hover:text-accent">
        {t('profile.reset')}
      </button>

      <section className="mt-6 max-w-3xl" data-testid="clear-data">
        {!confirming ? (
          <button
            type="button"
            onClick={() => {
              setConfirming(true)
              setCleared(false)
            }}
            className="rounded-full border-2 border-warn px-5 py-2 text-sm font-bold text-warn hover:bg-warn hover:text-on-accent"
          >
            {t('profile.clear')}
          </button>
        ) : (
          <div className="rounded-card bg-warn-bg p-4 text-sm text-warn" role="alertdialog" aria-labelledby="clear-q">
            <p id="clear-q" className="font-bold">{t('profile.clearConfirm')}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  clearPersonalData()
                  setConfirming(false)
                  setCleared(true)
                }}
                className="rounded-full bg-warn px-5 py-1.5 font-bold text-on-accent"
                data-testid="clear-yes"
              >
                {t('profile.clearYes')}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="rounded-full border-2 border-warn px-5 py-1.5 font-bold">
                {t('profile.clearNo')}
              </button>
            </div>
          </div>
        )}
        {cleared && (
          <p role="status" className="mt-3 text-sm font-semibold text-soft" data-testid="cleared">
            {t('profile.cleared')}
          </p>
        )}
      </section>
    </div>
  )
}
