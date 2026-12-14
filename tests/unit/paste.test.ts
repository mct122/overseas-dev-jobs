import { describe, expect, it } from 'vitest'
import { scoreJob } from '@/lib/match'
import { jobFromPaste } from '@/lib/paste'
import { DEFAULT_PROFILE } from '@/lib/profile'

const base = { title: 'Full-Stack Developer', company: 'Acme', location: 'Vancouver, BC', url: 'https://jobs.example/1', text: 'We use React, TypeScript and Java. 3+ years of experience.' }

describe('jobFromPaste', () => {
  it('turns pasted text into a scorable job without any network call', () => {
    const job = jobFromPaste(base)
    expect(job).toMatchObject({ source: 'manual', title: 'Full-Stack Developer', company: 'Acme', url: 'https://jobs.example/1', remote: false })
    const m = scoreJob(job, DEFAULT_PROFILE)
    expect(m.matched).toEqual(expect.arrayContaining(['React', 'TypeScript', 'Java']))
    expect(m.location).toBe('local')
    expect(m.seniority.required).toBe(3)
  })

  it('gives the same id to the same posting and a different one otherwise', () => {
    expect(jobFromPaste(base).id).toBe(jobFromPaste({ ...base, url: '' }).id)
    expect(jobFromPaste(base).id).not.toBe(jobFromPaste({ ...base, text: 'Go and Rust' }).id)
    expect(jobFromPaste(base).id).toMatch(/^manual-[a-z0-9]+$/)
  })

  it('drops links that are not http(s), trims and clips input, and spots remote', () => {
    const job = jobFromPaste({ ...base, url: 'javascript:alert(1)', title: '  Dev  ', text: `Remote in Canada. ${'x'.repeat(20000)}` })
    expect(job.url).toBe('')
    expect(job.title).toBe('Dev')
    expect(job.description.length).toBe(12000)
    expect(job.remote).toBe(true)
  })
})
