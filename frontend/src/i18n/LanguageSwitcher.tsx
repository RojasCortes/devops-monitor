import { Button, Column, Dropdown, Option } from '@once-ui-system/core'
import type { Language } from '../lib/language'
import { useI18n } from './useI18n'

// Each language is named in itself, so people can find theirs.
const languages: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useI18n()
  const current = languages.find(({ value }) => value === language)!.label

  return (
    <Dropdown
      placement="bottom-end"
      selectedOption={language}
      trigger={
        <Button
          type="button"
          size="s"
          variant="tertiary"
          suffixIcon="chevronDown"
          label={current}
          aria-label={`${t.language}: ${current}`}
        />
      }
    >
      <Column padding="4" gap="2" minWidth="8rem">
        {languages.map(({ value, label }) => (
          <Option
            key={value}
            value={value}
            label={label}
            selected={value === language}
            onClick={() => setLanguage(value)}
          />
        ))}
      </Column>
    </Dropdown>
  )
}
