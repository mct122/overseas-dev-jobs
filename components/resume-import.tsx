'use client'
import Link from 'next/link'
import { useState } from 'react'
import { useLang } from '@/lib/i18n'
import { minSalaryFromInput } from '@/lib/profile'
import { extractResume, RESUME_MAX_CHARS, type ResumeExtract } from '@/lib/resume'
import { SKILLS } from '@/lib/skills'
import { useProfile, useScoreFor } from '@/lib/store'

const field = 'mt-1 w-full rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 focus:border-accent focus:outline-none'

type Draft = { skills: string[]; years: string; location: string; minSalary: string; yearsFrom: ResumeExtract['yearsFrom'] }

/**
 * "Use it with your own resume": paste plain text, see what was found as
 * editable chips and fields, then save it as the profile. The text is read in
 * this component only: it is not stored and never put in a request.
 */
export function ResumeImport() {
  const { t } = useLang()
  const [profile, setProfile] = useProfile()
  const [, setScoreFor] = useScoreFor()
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saved, setSaved] = useState(false)
  const [adding, setAdding] = useState('')

  function read() {
    const r = extractResume(text)
    setSaved(false)
    setDraft({
      skills: r.skills,
      years: r.years === null ? String(profile.yearsExperience) : String(r.years),
      yearsFrom: r.yearsFrom,
      location: r.location ?? profile.location,
      minSalary: profile.minSalary === null ? '' : String(profile.minSalary),
    })
  }

  function save() {
    if (!draft) return
    const years = Math.max(0, Math.min(40, Math.round(Number(draft.years) || 0)))
    setProfile((p) => ({
      ...p,
      skills: draft.skills,
      yearsExperience: years,
      location: draft.location.trim().slice(0, 80),
      minSalary: minSalaryFromInput(draft.minSalary),
    }))
    setScoreFor('me')
    setDraft(null)
    setText('')
    setSaved(true)
  }

  const others = draft ? SKILLS.filter((s) => !draft.skills.includes(s.name)) : []

  return (
    <section id="resume" className="mt-8 max-w-3xl scroll-mt-6 rounded-card bg-panel p-5 shadow-card md:p-6" data-testid="resume">
      <h2 className="text-lg font-extrabold">{t('resume.title')}</h2>
      <p className="mt-1 text-sm text-soft">{t('resume.privacy')}</p>

      {!draft && (
        <>
          <label className="mt-4 block text-sm font-bold text-soft">
            {t('resume.paste')}
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={RESUME_MAX_CHARS}
              rows={7}
              className={`${field} font-normal`}
              data-testid="resume-text"
            />
          </label>
          <button
            type="button"
            onClick={read}
            disabled={!text.trim()}
            className="mt-3 rounded-full bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50"
            data-testid="resume-read"
          >
            {t('resume.read')}
          </button>
          {saved && (
            <p className="mt-3 text-sm font-semibold text-accent" role="status" data-testid="resume-saved">
              {t('resume.saved')}{' '}
              <Link href="/" className="underline">
                {t('resume.seeJobs')}
              </Link>
            </p>
          )}
        </>
      )}

      {draft && (
        <div className="mt-4 space-y-4" data-testid="resume-found">
          <div>
            <h3 className="text-sm font-bold text-soft" aria-live="polite">
              {t('resume.skills', { n: draft.skills.length })}
            </h3>
            {draft.skills.length === 0 && <p className="mt-1 text-sm text-dim">{t('resume.noSkills')}</p>}
            <ul className="mt-2 flex flex-wrap gap-1.5" data-testid="resume-chips">
              {draft.skills.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, skills: draft.skills.filter((x) => x !== s) })}
                    aria-label={t('resume.remove', { skill: s })}
                    className="inline-flex items-center gap-1 rounded-full border border-accent bg-accent/10 px-3 py-0.5 text-sm font-semibold text-accent hover:bg-accent hover:text-on-accent"
                  >
                    {s} <span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ul>
            <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-soft">
              {t('resume.add')}
              <select
                value={adding}
                onChange={(e) => {
                  if (e.target.value) setDraft({ ...draft, skills: [...draft.skills, e.target.value] })
                  setAdding('')
                }}
                className="rounded-[14px] border border-line-strong/60 bg-panel px-3 py-1.5 text-sm text-fg"
                data-testid="resume-add"
              >
                <option value="">{t('resume.addPick')}</option>
                {others.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-bold text-soft">
              {t('profile.years')}
              <input
                type="number"
                min={0}
                max={40}
                inputMode="numeric"
                value={draft.years}
                onChange={(e) => setDraft({ ...draft, years: e.target.value })}
                className={field}
                data-testid="resume-years"
              />
              <span className="mt-1 block text-xs font-normal text-dim">
                {t(draft.yearsFrom === 'stated' ? 'resume.yearsStated' : draft.yearsFrom === 'dates' ? 'resume.yearsDates' : 'resume.yearsNone')}
              </span>
            </label>
            <label className="block text-sm font-bold text-soft">
              {t('resume.location')}
              <input value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} className={field} data-testid="resume-location" />
              <span className="mt-1 block text-xs font-normal text-dim">{t('resume.locationHint')}</span>
            </label>
            <label className="block text-sm font-bold text-soft">
              {t('list.minPay')}
              <input
                type="number"
                min={0}
                step={5000}
                inputMode="numeric"
                value={draft.minSalary}
                onChange={(e) => setDraft({ ...draft, minSalary: e.target.value })}
                className={field}
                data-testid="resume-min-salary"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} className="rounded-full bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover" data-testid="resume-save">
              {t('resume.save')}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-full border-2 border-line-strong px-5 py-2 text-sm font-bold text-soft hover:border-accent hover:text-accent"
            >
              {t('resume.back')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
