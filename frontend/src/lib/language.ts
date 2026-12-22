export type Language = 'en' | 'es'

const KEY = 'monitor.language'

function detect(): Language {
  const saved = localStorage.getItem(KEY)
  if (saved === 'en' || saved === 'es') return saved
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en'
}

let current = detect()
document.documentElement.lang = current

export const getLanguage = () => current

export function saveLanguage(language: Language) {
  current = language
  document.documentElement.lang = language
  localStorage.setItem(KEY, language)
}
