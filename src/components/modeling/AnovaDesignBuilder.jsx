import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2, Play, Users, Info } from 'lucide-react'
import {
  Alert, Badge, Button, Card, CardBody, CardHeader,
  Label, Panel, PanelBody, PanelHeader, Select, Skeleton, Tabs, cn,
} from '../ui.jsx'

/**
 * Étape 1 du sous-module ANOVA/ANCOVA (M1bis) — écran DÉDIÉ, ne réutilise pas
 * SetupStep : le plan est plus riche (facteurs typés + covariables + sujet).
 *
 * Props :
 *  - variables       : [{ name, type: 'quantitative'|'qualitative', unique_count }]
 *  - loadingVariables
 *  - onValidate(payload) → { target, factors:[{name,type}], covariates, subjectId }
 *      Le parent (AnovaWorkflow) appelle l'API et remonte le résultat via `designResult`.
 *  - validating      : true pendant l'appel réseau
 *  - designResult    : dernière réponse de POST /anova/design (ou null)
 *  - validationError : message d'erreur réseau (ou null)
 */
export default function AnovaDesignBuilder({
  variables = [],
  loadingVariables = false,
  onValidate,
  validating = false,
  designResult = null,
  validationError = null,
}) {
  const { t } = useTranslation('modeling')
  const [target, setTarget] = useState('')
  const [factors, setFactors] = useState([{ key: 1, name: '', type: 'independent' }])
  const [nextKey, setNextKey] = useState(2)
  const [covariates, setCovariates] = useState([])
  const [subjectId, setSubjectId] = useState('')

  const targetCandidates = useMemo(
    () => variables.filter((v) => v.type === 'quantitative'),
    [variables],
  )

  const hasRepeated = factors.some((f) => f.type === 'repeated')
  const namedFactors = factors.filter((f) => f.name)

  // Noms déjà occupés (cible, facteurs, covariables, sujet) — pour éviter les doublons
  // entre les différents sélecteurs.
  const usedElsewhere = (exclude) => {
    const set = new Set(
      [target, ...factors.map((f) => f.name), ...covariates, subjectId].filter(Boolean),
    )
    if (exclude) set.delete(exclude)
    return set
  }

  const categoricalCandidatesFor = (currentName) => {
    const used = usedElsewhere(currentName)
    return variables.filter((v) => v.type === 'qualitative' && v.unique_count >= 2 && !used.has(v.name))
  }

  const covariateCandidates = useMemo(() => {
    const used = usedElsewhere(null)
    return variables.filter((v) => v.type === 'quantitative' && v.name !== target && !used.has(v.name))
  }, [variables, target, factors, covariates, subjectId])

  const subjectCandidates = useMemo(() => {
    const used = usedElsewhere(subjectId)
    return variables.filter((v) => !used.has(v.name))
  }, [variables, target, factors, covariates, subjectId])

  // Doublon : même variable choisie sur deux lignes de facteurs.
  const duplicateNames = useMemo(() => {
    const counts = {}
    for (const f of namedFactors) counts[f.name] = (counts[f.name] || 0) + 1
    return new Set(Object.keys(counts).filter((n) => counts[n] > 1))
  }, [namedFactors])

  const addFactor = () => {
    if (factors.length >= 5) return
    setFactors((prev) => [...prev, { key: nextKey, name: '', type: 'independent' }])
    setNextKey((k) => k + 1)
  }

  const removeFactor = (key) => setFactors((prev) => prev.filter((f) => f.key !== key))

  const updateFactor = (key, patch) =>
    setFactors((prev) => prev.map((f) => (f.key === key ? { ...f, ...patch } : f)))

  // Si plus aucun facteur n'est "répété", la covariable redevient possible mais
  // l'identifiant sujet n'a plus de raison d'être : on ne le vide pas tout seul
  // (l'utilisateur peut re-cocher un facteur répété juste après) — seule la
  // validation en tient compte.

  const preview = useMemo(
    () => detectCompositionPreview(namedFactors, covariates.length > 0, t),
    [namedFactors, covariates, t],
  )

  const canValidate =
    !!target &&
    namedFactors.length > 0 &&
    namedFactors.length === factors.length && // pas de ligne vide
    duplicateNames.size === 0 &&
    (!hasRepeated || !!subjectId) &&
    preview?.composition !== 'unsupported'

  const handleValidate = () => {
    if (!canValidate) return
    onValidate?.({
      target,
      factors: factors.map((f) => ({ name: f.name, type: f.type })),
      covariates: hasRepeated ? [] : covariates,
      subjectId: hasRepeated ? subjectId : null,
    })
  }

  if (loadingVariables) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full rounded-token-md" />
        <Skeleton className="h-32 w-full rounded-token-md" />
        <Skeleton className="h-20 w-full rounded-token-md" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader aside={<span className="font-mono">{t('anova.builder.variablesCount', { count: variables.length })}</span>}>
          {t('anova.builder.panelHeader')}
        </PanelHeader>
        <PanelBody className="space-y-6">
          {/* --- Cible --- */}
          <div>
            <Label htmlFor="anova-target" hint={t('anova.builder.targetHint')}>
              {t('anova.builder.targetLabel')}
            </Label>
            <Select id="anova-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t('anova.builder.targetPlaceholder')}</option>
              {targetCandidates.map((v) => (
                <option key={v.name} value={v.name}>{v.name}</option>
              ))}
            </Select>
            {targetCandidates.length === 0 && (
              <p className="mt-1.5 text-[12px] text-subtle">{t('anova.builder.targetNone')}</p>
            )}
          </div>

          {/* --- Facteurs --- */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label hint={t('anova.builder.factorsHint')}>
                {t('anova.builder.factorsLabel')}
              </Label>
              <span className="text-[11px] font-mono text-subtle">{t('anova.builder.factorsCount', { n: factors.length })}</span>
            </div>

            <div className="space-y-2.5">
              {factors.map((f) => {
                const options = categoricalCandidatesFor(f.name)
                const isDup = f.name && duplicateNames.has(f.name)
                return (
                  <div key={f.key}>
                    <div className="flex items-center gap-2">
                      <Select
                        className="flex-1"
                        value={f.name}
                        onChange={(e) => updateFactor(f.key, { name: e.target.value })}
                        aria-label={t('anova.builder.factorVariableAria')}
                      >
                        <option value="">{t('anova.builder.factorChoose')}</option>
                        {f.name && !options.some((o) => o.name === f.name) && (
                          <option value={f.name}>{f.name}</option>
                        )}
                        {options.map((v) => (
                          <option key={v.name} value={v.name}>{t('anova.builder.factorModalities', { name: v.name, count: v.unique_count })}</option>
                        ))}
                      </Select>

                      <Tabs
                        items={[
                          { value: 'independent', label: t('anova.builder.typeIndependent') },
                          { value: 'repeated', label: t('anova.builder.typeRepeated') },
                        ]}
                        value={f.type}
                        onChange={(val) => updateFactor(f.key, { type: val })}
                      />

                      <button
                        type="button"
                        onClick={() => removeFactor(f.key)}
                        disabled={factors.length === 1}
                        aria-label={t('anova.builder.factorRemoveAria')}
                        className={cn(
                          'p-2 rounded-token text-subtle hover:text-[var(--danger)] hover:bg-surface-2',
                          'disabled:opacity-30 disabled:cursor-not-allowed',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        )}
                      >
                        <Trash2 size={15} strokeWidth={1.8} />
                      </button>
                    </div>
                    {isDup && (
                      <p className="mt-1 text-[12px] text-[var(--danger)]">{t('anova.builder.factorDuplicate')}</p>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-2.5 flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                icon={Plus}
                onClick={addFactor}
                disabled={factors.length >= 5}
              >
                {t('anova.builder.addFactor')}
              </Button>
              {factors.length >= 5 && (
                <span className="text-[12px] text-subtle">
                  {t('anova.builder.maxReached')}
                </span>
              )}
            </div>
          </div>

          {/* --- Identifiant sujet (obligatoire dès qu'un facteur est répété) --- */}
          {hasRepeated && (
            <div>
              <Label htmlFor="anova-subject" hint={t('anova.builder.subjectHint')}>
                {t('anova.builder.subjectLabel')}
              </Label>
              <Select id="anova-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">{t('anova.builder.subjectChoose')}</option>
                {subjectCandidates.map((v) => (
                  <option key={v.name} value={v.name}>{v.name}</option>
                ))}
              </Select>
              <p className="mt-1.5 text-[12px] text-subtle flex items-center gap-1.5">
                <Users size={12} strokeWidth={2} /> {t('anova.builder.subjectRequired')}
              </p>
            </div>
          )}

          {/* --- Covariable(s) --- */}
          <div>
            <Label hint={t('anova.builder.covariatesHint')}>
              {t('anova.builder.covariatesLabel')}
            </Label>
            {hasRepeated ? (
              <Alert tone="neutral">
                {t('anova.builder.covariatesRepeatedDisabled')}
              </Alert>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-border rounded-token bg-surface divide-y divide-[var(--border)]">
                {covariateCandidates.map((v) => (
                  <label
                    key={v.name}
                    className="flex items-center gap-3 px-3 py-2 text-[13px] cursor-pointer hover:bg-surface-2 transition-colors duration-token"
                  >
                    <input
                      type="checkbox"
                      checked={covariates.includes(v.name)}
                      onChange={() =>
                        setCovariates((prev) =>
                          prev.includes(v.name) ? prev.filter((c) => c !== v.name) : [...prev, v.name],
                        )
                      }
                      className="accent-[var(--accent)]"
                    />
                    <span className="flex-1 text-fg font-mono text-[12px]">{v.name}</span>
                    <Badge tone="accent">{t('anova.builder.covariateBadge')}</Badge>
                  </label>
                ))}
                {covariateCandidates.length === 0 && (
                  <div className="px-3 py-3 text-[12.5px] text-subtle">
                    {t('anova.builder.covariatesNone')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* --- Bandeau live de composition --- */}
          {preview && (
            <Alert tone={preview.tone} title={preview.label}>
              {preview.detail}
            </Alert>
          )}

          <div className="flex items-center gap-3">
            <Button icon={Play} loading={validating} disabled={!canValidate} onClick={handleValidate}>
              {t('anova.builder.validate')}
            </Button>
            {!canValidate && namedFactors.length === 0 && (
              <span className="text-[12px] text-subtle">{t('anova.builder.validateHint')}</span>
            )}
          </div>
        </PanelBody>
      </Panel>

      {validationError && <Alert tone="danger">{validationError}</Alert>}

      {designResult && <DesignSummary result={designResult} />}
    </div>
  )
}

/* -----------------------------------------------------------------------------
   Détection CÔTÉ CLIENT de la composition — retour immédiat avant même l'appel
   réseau. Reflète _detect_composition côté backend (ml_anova.py) ; c'est
   volontairement un aperçu simple : la réponse de /anova/design reste la
   source de vérité (effectifs par cellule, avertissements, etc.).
----------------------------------------------------------------------------- */
function detectCompositionPreview(namedFactors, hasCovariates, t) {
  if (namedFactors.length === 0) return null
  const indep = namedFactors.filter((f) => f.type === 'independent').length
  const rep = namedFactors.filter((f) => f.type === 'repeated').length

  if (rep > 0 && hasCovariates) {
    return {
      composition: 'unsupported',
      tone: 'warning',
      label: t('anova.builder.previewUnsupportedCovRepeatedLabel'),
      detail: t('anova.builder.previewUnsupportedCovRepeatedDetail'),
    }
  }
  if (rep > 0 && indep === 0) {
    return {
      composition: 'repeated',
      tone: 'info',
      label: t('anova.builder.previewRepeatedLabel'),
      detail: t('anova.builder.previewRepeatedDetail', {
        extra: rep > 1 ? t('anova.builder.previewRepeatedExtraSphericity') : '',
      }),
    }
  }
  if (indep > 0 && rep === 0) {
    return {
      composition: 'independent',
      tone: 'info',
      label: hasCovariates
        ? t('anova.builder.previewIndependentLabelAncova')
        : t('anova.builder.previewIndependentLabel'),
      detail: hasCovariates
        ? t('anova.builder.previewIndependentDetailAncova')
        : t('anova.builder.previewIndependentDetail'),
    }
  }
  if (indep === 1 && rep === 1) {
    return {
      composition: 'mixed_1x1',
      tone: 'info',
      label: t('anova.builder.previewMixedLabel'),
      detail: t('anova.builder.previewMixedDetail'),
    }
  }
  return {
    composition: 'unsupported',
    tone: 'warning',
    label: t('anova.builder.previewUnsupportedMixLabel'),
    detail: t('anova.builder.previewUnsupportedMixDetail', { indep, rep }),
  }
}

/* -----------------------------------------------------------------------------
   Carte de résumé après validation — reflète la réponse de POST /anova/design.
----------------------------------------------------------------------------- */
function DesignSummary({ result }) {
  const { t } = useTranslation('modeling')
  if (!result.available) {
    return (
      <Alert tone="warning" title={t('anova.builder.summaryUnsupportedTitle')}>
        {result.message_fr}
      </Alert>
    )
  }

  const factorNames = (result.factors || []).map((f) => f.name)

  return (
    <Card>
      <CardHeader aside={<Badge tone={result.balanced ? 'success' : 'neutral'}>{result.balanced ? t('anova.builder.summaryBalanced') : t('anova.builder.summaryUnbalanced')}</Badge>}>
        {t('anova.builder.summaryValidated', { label: result.composition_label })}
      </CardHeader>
      <CardBody className="space-y-4">
        {result.warnings?.length > 0 && (
          <div className="space-y-2">
            {result.warnings.map((w, i) => <Alert key={i} tone="warning">{w}</Alert>)}
          </div>
        )}

        <div>
          <div className="eyebrow mb-2">{t('anova.builder.summaryCellCounts')}</div>
          <div className="max-h-64 overflow-y-auto overflow-x-auto border border-border rounded-token">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-surface-2">
                <tr className="text-left text-subtle">
                  {factorNames.map((fn) => (
                    <th key={fn} className="py-2 px-3 font-medium font-mono">{fn}</th>
                  ))}
                  <th className="py-2 px-3 font-medium text-right">{t('anova.builder.summaryHeaderN')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('anova.builder.summaryHeaderMean')}</th>
                </tr>
              </thead>
              <tbody>
                {(result.cells || []).map((c, i) => (
                  <tr key={i} className="border-t border-border">
                    {factorNames.map((fn) => (
                      <td key={fn} className="py-1.5 px-3 text-fg font-mono">{c.cell[fn]}</td>
                    ))}
                    <td className={cn('py-1.5 px-3 text-right font-mono tabular-nums', c.n < 5 ? 'text-[var(--warning)]' : 'text-fg')}>
                      {c.n}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">
                      {c.mean != null ? c.mean.toFixed(2) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[11px] text-subtle flex items-center gap-1.5">
            <Info size={12} strokeWidth={2} /> {t('anova.builder.summarySmallCellsNote')}
          </p>
        </div>
      </CardBody>
    </Card>
  )
}
