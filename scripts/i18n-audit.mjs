#!/usr/bin/env node
// Compteur de dette FR/EN — Node, zéro dépendance.
//
// 1) Liste les littéraux contenant des caractères accentués français hors
//    src/i18n/, src/content/ (prose bilingue voulue), backend/locales/
//    (catalogues bilingues voulus), commentaires, et fichiers à enums
//    exclus explicitement.
// 2) Compare les jeux de clés fr/en de src/i18n/*.json et signale les clés
//    manquantes ou orphelines.
//
// Limite connue (documentée) : ACCENT_RE ne détecte que les lettres
// françaises accentuées. Un texte français 100% ASCII ("moyenne", "constante
// (omega)"...) est invisible ici — une relecture manuelle ciblée reste
// nécessaire à chaque audit final.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname } from 'node:path'

const ROOT = process.cwd()
const ACCENT_RE = /[àâäéèêëïîôöùûüçÀÂÄÉÈÊËÏÎÔÖÙÛÜÇ]/

const EXCLUDED_DIRS = [
  'node_modules', '.git', 'dist', 'venv', 'backend/venv',
  'src/i18n', 'src/content', 'backend/locales',
]

// Fichiers à enums porteurs de logique : leur français résiduel est voulu.
const EXCLUDED_FILES = new Set([
  // Rempli au fil des lots, à mesure que des registres/enums légitimes
  // apparaissent (patron : Time_Series_Studio model_registry.R, verdicts.js).
  // backend/constants.py : code mort — seul DEFAULTS (sans texte) est importé
  // ailleurs, tous les dicts de libellés FR ne sont jamais lus (vérifié par
  // grep exhaustif des imports le 2026-08-23). Ne pas traduire du texte que
  // personne ne voit jamais.
  'backend/constants.py',
])

const SCAN_EXT = new Set(['.js', '.jsx', '.py'])

function isExcludedDir(relPath) {
  const norm = relPath.split('\\').join('/')
  return EXCLUDED_DIRS.some((d) => norm === d || norm.startsWith(d + '/'))
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const rel = relative(ROOT, full)
    if (isExcludedDir(rel)) continue
    const st = statSync(full)
    if (st.isDirectory()) {
      walk(full, files)
    } else if (SCAN_EXT.has(extname(full))) {
      files.push(full)
    }
  }
  return files
}

function scanAccents() {
  const hits = []
  for (const file of walk(ROOT)) {
    const rel = relative(ROOT, file).split('\\').join('/')
    if (EXCLUDED_FILES.has(rel)) continue
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, i) => {
      const trimmed = line.trim()
      if (!trimmed) return
      // Exclusion grossière des lignes 100% commentaire.
      if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) return
      if (ACCENT_RE.test(line)) {
        hits.push({ file: rel, line: i + 1, text: trimmed.slice(0, 120) })
      }
    })
  }
  return hits
}

function loadJsonNamespaces(dir) {
  const ns = {}
  let files = []
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json'))
  } catch {
    return ns
  }
  for (const f of files) {
    const name = f.replace(/\.json$/, '')
    ns[name] = JSON.parse(readFileSync(join(dir, f), 'utf8'))
  }
  return ns
}

function flattenKeys(obj, prefix = '') {
  const keys = []
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full))
    } else {
      keys.push(full)
    }
  }
  return keys
}

function compareNamespaces() {
  const fr = loadJsonNamespaces(join(ROOT, 'src/i18n/fr'))
  const en = loadJsonNamespaces(join(ROOT, 'src/i18n/en'))
  const allNs = new Set([...Object.keys(fr), ...Object.keys(en)])
  const problems = []
  for (const ns of allNs) {
    const frKeys = new Set(flattenKeys(fr[ns] ?? {}))
    const enKeys = new Set(flattenKeys(en[ns] ?? {}))
    for (const k of frKeys) if (!enKeys.has(k)) problems.push(`[${ns}] manquante en EN : ${k}`)
    for (const k of enKeys) if (!frKeys.has(k)) problems.push(`[${ns}] orpheline en EN (absente en FR) : ${k}`)
  }
  return { namespaces: [...allNs], problems }
}

const accentHits = scanAccents()
const { namespaces, problems } = compareNamespaces()

console.log(`Espaces de noms i18next : ${namespaces.length} (${namespaces.join(', ') || 'aucun'})`)
console.log(`Clés fr/en incohérentes : ${problems.length}`)
for (const p of problems) console.log('  - ' + p)

console.log(`\nFrançais résiduel (accents) hors src/i18n, src/content, backend/locales : ${accentHits.length} lignes`)
for (const h of accentHits.slice(0, 200)) {
  console.log(`  ${h.file}:${h.line}  ${h.text}`)
}
if (accentHits.length > 200) console.log(`  ... et ${accentHits.length - 200} de plus`)

process.exit(problems.length > 0 ? 1 : 0)
