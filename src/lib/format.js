// Formatage des nombres sensible à la langue active. Remplace les
// `toLocaleString('fr-FR')` codés en dur, qui affichent des séparateurs
// français ("1 234,5") même quand l'interface est passée en anglais.
import i18n from '../i18n/index.js'

function locale() {
  return i18n.language === 'en' ? 'en-US' : 'fr-FR'
}

export function fmtNum(value, options) {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  return Number(value).toLocaleString(locale(), options)
}

export function fmtInt(value) {
  return fmtNum(value, { maximumFractionDigits: 0 })
}
