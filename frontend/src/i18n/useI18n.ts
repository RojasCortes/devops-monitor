import { createContext, useContext } from 'react'
import type { Language } from '../lib/language'
import type { Messages } from './en'

type I18n = {
  language: Language
  setLanguage: (language: Language) => void
  t: Messages
}

export const I18nContext = createContext<I18n | null>(null)

export function useI18n() {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error('useI18n must be used inside I18nProvider')
  return i18n
}
