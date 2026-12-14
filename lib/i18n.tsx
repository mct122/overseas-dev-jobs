'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_LANG, isLang, LANG_KEY, translateWith, type Dict, type DictKey, type Lang, type Vars } from './i18n-core'
import { EN } from './i18n-en'

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: DictKey, v?: Vars) => string }

const LangContext = createContext<Ctx>({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (k, v) => translateWith(EN, k, v),
})

// English is in the bundle; Japanese is a separate chunk, fetched once when it is first chosen.
let jaDict: Promise<Dict> | null = null
const loadDict = (l: Lang): Promise<Dict> => (l === 'ja' ? (jaDict ??= import('./i18n-ja').then((mod) => mod.JA)) : Promise.resolve(EN))

export function LangProvider({ children }: { children: ReactNode }) {
  // The language and its strings change together, so a page never mixes the two.
  const [state, setState] = useState<{ lang: Lang; dict: Dict }>({ lang: DEFAULT_LANG, dict: EN })
  const wanted = useRef<Lang>(DEFAULT_LANG)

  const show = useCallback((l: Lang) => {
    wanted.current = l
    void loadDict(l).then((dict) => {
      if (wanted.current === l) setState((s) => (s.lang === l ? s : { lang: l, dict }))
    })
  }, [])

  useEffect(() => {
    // Read the saved choice once after hydration.
    const saved = window.localStorage.getItem(LANG_KEY)
    if (isLang(saved) && saved !== DEFAULT_LANG) show(saved)
  }, [show])

  useEffect(() => {
    document.documentElement.lang = state.lang
  }, [state.lang])

  const setLang = useCallback(
    (l: Lang) => {
      window.localStorage.setItem(LANG_KEY, l)
      show(l)
    },
    [show],
  )

  const value = useMemo<Ctx>(() => ({ lang: state.lang, setLang, t: (k, v) => translateWith(state.dict, k, v) }), [state, setLang])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang() {
  return useContext(LangContext)
}
