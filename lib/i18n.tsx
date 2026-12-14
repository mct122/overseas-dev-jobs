'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_LANG, isLang, LANG_KEY, translate, type DictKey, type Lang } from './i18n-core'

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: DictKey, v?: Record<string, string | number>) => string }

const LangContext = createContext<Ctx>({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (k, v) => translate(DEFAULT_LANG, k, v),
})

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG)

  useEffect(() => {
    const saved = window.localStorage.getItem(LANG_KEY)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved choice once after hydration
    if (isLang(saved)) setLangState(saved)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    window.localStorage.setItem(LANG_KEY, l)
  }, [])

  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (k, v) => translate(lang, k, v) }), [lang, setLang])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang() {
  return useContext(LangContext)
}
