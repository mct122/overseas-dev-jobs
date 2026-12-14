import { EN } from './i18n-en'

// Language helpers. The strings are in lib/i18n-en.ts and lib/i18n-ja.ts;
// English is the default and the only dictionary in every page's bundle.

export type Lang = 'en' | 'ja'
export const LANGS: Lang[] = ['en', 'ja']
export const DEFAULT_LANG: Lang = 'en'
export const LANG_KEY = 'lang'

export function isLang(v: unknown): v is Lang {
  return v === 'en' || v === 'ja'
}

export type DictKey = keyof typeof EN
export type Dict = Record<DictKey, string>
export type Vars = Record<string, string | number>

/** Looks `key` up in `dict` (English when missing) and fills in `{placeholders}`. */
export function translateWith(dict: Partial<Dict>, key: DictKey, vars: Vars = {}): string {
  const template: string = dict[key] ?? EN[key] ?? key
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`))
}

export function formatCad(n: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'en-CA', {
    style: 'currency',
    currency: 'CAD',
    maximumFractionDigits: 0,
  }).format(n)
}

export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-CA', { month: 'short', day: 'numeric' }).format(d)
}
