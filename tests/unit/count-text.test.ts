import { describe, expect, it } from 'vitest'
import { COUNT_SLOT, countAffixes } from '@/lib/count-text'
import { translateWith } from '@/lib/i18n-core'
import { EN } from '@/lib/i18n-en'
import { JA } from '@/lib/i18n-ja'

describe('countAffixes', () => {
  it('finds the words around the number in both languages', () => {
    expect(countAffixes(translateWith(EN, 'list.count', { n: COUNT_SLOT }))).toEqual(['', ' jobs'])
    expect(countAffixes(translateWith(JA, 'list.count', { n: COUNT_SLOT }))).toEqual(['', '件'])
    expect(countAffixes(translateWith(EN, 'view.saved', { n: COUNT_SLOT }))).toEqual(['Saved (', ')'])
    expect(countAffixes(translateWith(JA, 'view.all', { n: COUNT_SLOT }))).toEqual(['すべて（', '）'])
  })

  it('keeps a sentence without a number whole', () => {
    expect(countAffixes('Loading')).toEqual(['Loading', ''])
  })
})
