import { salaryFromText } from './pay-text'
import type { Job } from './types'

const REMOTE = /\bremote\b/i

/** A stable id from the text, so saving the same posting twice updates one tracker entry. */
function idFor(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return `manual-${(h >>> 0).toString(36)}`
}

/** Builds a job from text the user pasted. Nothing leaves the browser except the optional analysis call. */
export function jobFromPaste(f: { title: string; company: string; location: string; url: string; text: string }): Job {
  const title = f.title.trim().slice(0, 300)
  const description = f.text.trim().slice(0, 12000)
  const location = f.location.trim().slice(0, 200)
  const url = /^https?:\/\//i.test(f.url.trim()) ? f.url.trim().slice(0, 2000) : ''
  return {
    id: idFor(`${title}|${f.company.trim()}|${description.slice(0, 500)}`),
    source: 'manual',
    title,
    company: f.company.trim().slice(0, 200),
    location,
    remote: REMOTE.test(`${title} ${location} ${description}`),
    description,
    url,
    ...(salaryFromText(description) ?? { salaryMin: null, salaryMax: null }),
    salaryPredicted: false,
    contractType: null,
    postedAt: new Date().toISOString(),
  }
}
