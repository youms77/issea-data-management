import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpenCheck, ChevronDown } from 'lucide-react'
import { Badge, Card, CardBody, Label, Select, cn } from '../ui.jsx'

/**
 * Étape 2 — Choix du modèle.
 * Cartes des modèles du sous-module actif (issues du registre backend).
 * Dès la sélection, la carte « Hypothèses & conditions du modèle » s'affiche.
 * Pour le logit multinomial : sélecteur de la catégorie de référence.
 *
 * Props :
 *  - models              : entrées du registre pour le sous-module actif
 *  - selectedModelId      : id sélectionné (ou null)
 *  - onSelect(id)
 *  - targetClasses        : modalités de la cible (pour le sélecteur de référence)
 *  - referenceCategory    : catégorie choisie (ou null = défaut backend)
 *  - onReferenceCategoryChange(cat)
 */
export default function ModelPicker({
  models = [], selectedModelId, onSelect,
  targetClasses = [], referenceCategory = null, onReferenceCategoryChange,
}) {
  const selected = models.find((m) => m.id === selectedModelId) || null
  const dynamicEntry = selected
    ? Object.entries(selected.hyperparams?.schema || {}).find(([, spec]) => spec.dynamic === 'target_classes')
    : null

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {models.map((m) => (
          <ModelCard
            key={m.id}
            model={m}
            active={m.id === selectedModelId}
            onSelect={() => m.available && onSelect?.(m.id)}
          />
        ))}
      </div>

      {selected && <HypothesesCard model={selected} />}

      {selected && dynamicEntry && (
        <ReferenceCategoryPicker
          spec={dynamicEntry[1]}
          classes={targetClasses}
          value={referenceCategory}
          onChange={onReferenceCategoryChange}
        />
      )}
    </div>
  )
}

function ModelCard({ model, active, onSelect }) {
  const { t } = useTranslation('modeling')
  const disabled = !model.available
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        'text-left rounded-token-md border p-4 transition-all duration-token',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        disabled
          ? 'border-dashed border-border bg-surface opacity-60 cursor-not-allowed'
          : active
            ? 'border-[var(--accent)] bg-accent-weak shadow-token-sm'
            : 'border-border bg-surface hover:border-border-strong hover:shadow-token-sm'
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className={cn('text-[14px] font-semibold', active ? 'text-accent' : 'text-fg')}>
          {model.label}
        </span>
        {disabled && <Badge tone="neutral">{t('modelPicker.comingSoon')}</Badge>}
      </div>
      <p className="text-[12.5px] text-muted leading-relaxed">{model.description}</p>
    </button>
  )
}

/**
 * Carte « Hypothèses & conditions du modèle » — informations FACTUELLES issues
 * du registre (fond neutre : ce n'est PAS la carte IA, rien n'est généré).
 */
export function HypothesesCard({ model }) {
  const { t } = useTranslation('modeling')
  const [showEngine, setShowEngine] = useState(false)
  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid place-items-center w-8 h-8 rounded-token bg-surface-2 text-muted">
              <BookOpenCheck size={16} strokeWidth={1.8} />
            </span>
            <div>
              <div className="text-[14px] font-semibold text-fg">
                {t('modelPicker.hypothesesTitle')}
              </div>
              <div className="text-[12px] text-subtle">{model.label}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowEngine((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-subtle hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-token px-1"
            aria-expanded={showEngine}
          >
            {t('modelPicker.technicalDetails')}
            <ChevronDown size={12} className={cn('transition-transform duration-token', showEngine && 'rotate-180')} />
          </button>
        </div>

        {showEngine && (
          <div className="flex items-center gap-2">
            <Badge tone="neutral">{t('modelPicker.engineBadge', { engine: model.engine })}</Badge>
            <Badge tone="neutral">{t('modelPicker.idBadge', { id: model.id })}</Badge>
          </div>
        )}

        <ul className="space-y-1.5">
          {model.hypotheses.map((h, i) => (
            <li key={i} className="flex gap-2 text-[13px] text-fg leading-relaxed">
              <span className="mt-[7px] w-1 h-1 rounded-full bg-[var(--fg-subtle)] shrink-0" aria-hidden="true" />
              {h}
            </li>
          ))}
        </ul>

        {model.notes && <p className="text-[12.5px] text-muted leading-relaxed border-t border-border pt-3">{model.notes}</p>}
      </CardBody>
    </Card>
  )
}

/* ---------- Catégorie de référence (logit multinomial) ---------- */

function ReferenceCategoryPicker({ spec, classes, value, onChange }) {
  const { t } = useTranslation('modeling')
  return (
    <Card>
      <CardBody className="space-y-2">
        <Label htmlFor="ref-cat" hint={spec.help_fr}>{spec.label_fr}</Label>
        <Select id="ref-cat" value={value || ''} onChange={(e) => onChange?.(e.target.value || null)}>
          <option value="">{t('modelPicker.referenceDefault')}</option>
          {classes.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <p className="text-[12px] text-subtle">
          {t('modelPicker.referenceNote')}
        </p>
      </CardBody>
    </Card>
  )
}