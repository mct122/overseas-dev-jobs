import { translateWith, type DictKey, type Lang, type Vars } from './i18n-core'
import { EN } from './i18n-en'
import { JA } from './i18n-ja'

// Both dictionaries together, for tests and checks. The browser does not use
// this module: it loads the Japanese strings only when they are needed.

export const DICT = { en: EN, ja: JA } as const

export function translate(lang: Lang, key: DictKey, vars: Vars = {}): string {
  return translateWith(DICT[lang], key, vars)
}
