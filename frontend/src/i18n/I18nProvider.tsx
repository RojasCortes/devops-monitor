import { LabelsProvider } from '@once-ui-system/core'
import { es as onceUiEs } from '@once-ui-system/core/locales/es'
import { useMemo, useState, type ReactNode } from 'react'
import { getLanguage, saveLanguage, type Language } from '../lib/language'
import { en } from './en'
import { es } from './es'
import { I18nContext } from './useI18n'

const messages = { en, es }
// The words Once UI writes by itself, such as "Next page". English is its default.
const onceUiLabels = { en: {}, es: onceUiEs }

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(getLanguage)

  const i18n = useMemo(
    () => ({
      language,
      setLanguage: (next: Language) => {
        saveLanguage(next)
        setLanguage(next)
      },
      t: messages[language],
    }),
    [language],
  )

  return (
    <I18nContext value={i18n}>
      <LabelsProvider labels={onceUiLabels[language]}>{children}</LabelsProvider>
    </I18nContext>
  )
}
