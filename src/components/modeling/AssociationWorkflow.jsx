/* =============================================================================
   AssociationWorkflow — règles d'association (module Modèles spécialisés)
   -----------------------------------------------------------------------------
   Trois étapes, dont une qui n'existe nulle part ailleurs dans l'application :
   l'APERÇU des transactions. C'est délibéré. L'erreur qui coûte le plus cher
   ici est de lancer Apriori sur des données où chaque valeur forme un article
   unique (une variable continue, un identifiant) : le calcul part pour très
   longtemps et ne trouve rien. L'aperçu montre le nombre d'articles distincts
   et la taille des paniers avant de lancer quoi que ce soit.

   Le tableau des règles trie par lift, jamais par confiance : une confiance
   élevée n'est souvent qu'un effet de fréquence.
   ========================================================================== */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Eye, Play, ShoppingBasket, SlidersHorizontal } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  Alert, Badge, Button, Card, CardBody, Empty, InfoPopover, Label, Panel, PanelBody,
  PanelHeader, Section, Select, Skeleton, cn,
} from '../ui.jsx'
import { ChartTooltip, useRechartsTheme } from '../charts/RechartsTheme.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

import StepNav from './StepNav.jsx'
import ModelPicker from './ModelPicker.jsx'
import { num } from './UnsupervisedResults.jsx'

const STEPS = [
  { id: 'data', label: 'Forme des données', icon: SlidersHorizontal, available: true },
  { id: 'preview', label: 'Aperçu des transactions', icon: Eye, available: true },
  { id: 'rules', label: 'Règles trouvées', icon: ShoppingBasket, available: true },
]

export default function AssociationWorkflow({ models = [], variables = [] }) {
  const { sessionId } = useData()

  const [step, setStep] = useState('data')
  const [layout, setLayout] = useState('wide')
  const [transactionCol, setTransactionCol] = useState('')
  const [itemCol, setItemCol] = useState('')
  const [columns, setColumns] = useState([])
  const [modelId, setModelId] = useState(models[0]?.id || null)

  const [params, setParams] = useState({
    min_support: 0.05, min_confidence: 0.5, min_lift: 1.0, max_size: 3,
  })
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (models.length > 0 && !models.some((m) => m.id === modelId)) setModelId(models[0].id)
  }, [models, modelId])

  useEffect(() => {
    if (!sessionId) return
    let cancelled = false
    api.modeling.association.result(sessionId)
      .then((res) => { if (!cancelled && res.result) setResult(res.result) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [sessionId])

  const payload = useMemo(() => (
    layout === 'long'
      ? { layout, transaction_col: transactionCol, item_col: itemCol }
      : { layout, columns }
  ), [layout, transactionCol, itemCol, columns])

  const ready = layout === 'long'
    ? !!transactionCol && !!itemCol
    : columns.length >= 2

  const runPreview = useCallback(async () => {
    setBusy('preview')
    setError(null)
    try {
      const res = await api.modeling.association.preview(sessionId, payload)
      setPreview(res)
      setParams((p) => ({ ...p, min_support: res.suggested_min_support }))
      setStep('preview')
    } catch (e) {
      setPreview(null)
      setError(e.message || "L'aperçu a échoué.")
    } finally {
      setBusy(null)
    }
  }, [sessionId, payload])

  const runMine = useCallback(async () => {
    setBusy('mine')
    setError(null)
    try {
      setResult(await api.modeling.association.mine(sessionId, { ...payload, ...params }))
      setStep('rules')
    } catch (e) {
      setError(e.message || 'La recherche de règles a échoué.')
    } finally {
      setBusy(null)
    }
  }, [sessionId, payload, params])

  const steps = useMemo(() => STEPS.map((s) => ({
    ...s,
    done: s.id === 'data' ? ready : s.id === 'preview' ? !!preview : !!result,
  })), [ready, preview, result])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
      <StepNav steps={steps} current={step} onChange={setStep} />

      <div className="min-w-0 space-y-6">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        {step === 'data' && (
          <Section eyebrow="Étape 1" title="Décrire la forme des données."
            subtitle="Une transaction, c'est un ensemble d'éléments présents ensemble. Deux mises en forme existent, et il faut dire laquelle vous avez.">
            <LayoutCard
              layout={layout} onLayout={setLayout}
              variables={variables}
              transactionCol={transactionCol} onTransactionCol={setTransactionCol}
              itemCol={itemCol} onItemCol={setItemCol}
              columns={columns} onColumns={setColumns}
              ready={ready}
              busy={busy === 'preview'}
              onPreview={runPreview}
            />
            <div className="mt-6">
              <ModelPicker models={models} selectedModelId={modelId} onSelect={setModelId} />
            </div>
          </Section>
        )}

        {step === 'preview' && (
          <Section eyebrow="Étape 2" title="Regarder les transactions avant de chercher."
            subtitle="Cet écran existe pour une raison : lancer une recherche sur des données où chaque valeur forme un article unique consomme beaucoup de temps pour ne rien trouver.">
            {!preview ? (
              <Empty icon={Eye} title="Aucun aperçu pour l'instant"
                     description="Revenez à l'étape 1 et lancez l'aperçu des transactions." />
            ) : (
              <PreviewPanel
                preview={preview}
                params={params}
                onParams={setParams}
                busy={busy === 'mine'}
                onMine={runMine}
              />
            )}
          </Section>
        )}

        {step === 'rules' && (
          <Section eyebrow="Étape 3" title="Lire les règles."
            subtitle="Triées par lift, pas par confiance : c'est le lift qui dit si une cooccurrence dépasse ce que le hasard produirait.">
            {!result ? (
              <Empty icon={ShoppingBasket} title="Aucune règle pour l'instant"
                     description="Lancez la recherche depuis l'aperçu des transactions." />
            ) : (
              <RulesPanel result={result} sessionId={sessionId} />
            )}
          </Section>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Étape 1 — forme des données
--------------------------------------------------------------------------- */

function LayoutCard({ layout, onLayout, variables, transactionCol, onTransactionCol,
                      itemCol, onItemCol, columns, onColumns, ready, busy, onPreview }) {
  const toggle = (name) => {
    onColumns(columns.includes(name) ? columns.filter((n) => n !== name) : [...columns, name])
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <LayoutOption
          active={layout === 'wide'}
          onSelect={() => onLayout('wide')}
          title="Une ligne par observation"
          description="Chaque colonne retenue apporte ses modalités comme éléments : « diplôme = supérieur », « milieu = rural ». C'est la forme d'un fichier d'enquête classique."
        />
        <LayoutOption
          active={layout === 'long'}
          onSelect={() => onLayout('long')}
          title="Une ligne par élément"
          description="Deux colonnes : l'identifiant de la transaction et l'élément qu'elle contient. C'est la forme d'un ticket de caisse ou d'un journal d'événements."
        />
      </div>

      <Panel>
        <PanelHeader>Colonnes à utiliser</PanelHeader>
        <PanelBody className="space-y-4">
          {layout === 'long' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="assoc-tid" hint="Ce qui regroupe les éléments">
                  Identifiant de transaction
                </Label>
                <Select id="assoc-tid" value={transactionCol} onChange={(e) => onTransactionCol(e.target.value)}>
                  <option value="">Choisir la colonne…</option>
                  {variables.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="assoc-item" hint="L'élément présent dans la transaction">
                  Élément
                </Label>
                <Select id="assoc-item" value={itemCol} onChange={(e) => onItemCol(e.target.value)}>
                  <option value="">Choisir la colonne…</option>
                  {variables.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                </Select>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {variables.map((v) => {
                  const on = columns.includes(v.name)
                  return (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => toggle(v.name)}
                      aria-pressed={on}
                      className={cn(
                        'px-2.5 py-1.5 rounded-token text-[12.5px] border transition-all duration-token',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        on
                          ? 'border-[var(--accent)] bg-accent-weak text-accent'
                          : 'border-border bg-surface text-muted hover:text-fg hover:border-border-strong',
                      )}
                    >
                      {v.name}
                    </button>
                  )
                })}
              </div>
              <p className="text-[12px] text-muted leading-relaxed">
                Évitez les variables continues et les identifiants : chaque valeur y forme un
                élément unique, qui n'apparaît qu'une fois et ne peut donc participer à aucune
                régularité. Discrétisez-les d'abord au Prétraitement.
              </p>
            </>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button onClick={onPreview} disabled={!ready || busy}>
              <Eye size={15} />{busy ? 'Lecture…' : 'Voir les transactions'}
            </Button>
            {!ready && (
              <span className="text-[12.5px] text-muted">
                {layout === 'long'
                  ? 'Choisissez les deux colonnes.'
                  : 'Retenez au moins deux colonnes : une règle relie au moins deux éléments.'}
              </span>
            )}
          </div>
        </PanelBody>
      </Panel>
    </div>
  )
}

function LayoutOption({ active, onSelect, title, description }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        'text-left rounded-token-md border p-4 transition-all duration-token',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        active
          ? 'border-[var(--accent)] bg-accent-weak shadow-token-sm'
          : 'border-border bg-surface hover:border-border-strong hover:shadow-token-sm',
      )}
    >
      <span className={cn('block text-[14px] font-semibold mb-1', active ? 'text-accent' : 'text-fg')}>
        {title}
      </span>
      <span className="block text-[12.5px] text-muted leading-relaxed">{description}</span>
    </button>
  )
}

/* ---------------------------------------------------------------------------
   Étape 2 — aperçu et réglages
--------------------------------------------------------------------------- */

function PreviewPanel({ preview, params, onParams, busy, onMine }) {
  const t = useRechartsTheme()

  return (
    <div className="space-y-6">
      <Alert tone="neutral">{preview.message_fr}</Alert>
      {preview.warnings.map((w, i) => <Alert key={i} tone="warning">{w}</Alert>)}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Tile label="Transactions" value={preview.n_transactions} digits={0} />
        <Tile label="Éléments distincts" value={preview.n_items} digits={0} />
        <Tile label="Éléments par transaction" value={preview.mean_items} digits={2} hint="en moyenne" />
      </div>

      <Panel>
        <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">
          {preview.top_items.length} plus fréquents
        </span>}>
          Éléments les plus fréquents
        </PanelHeader>
        <PanelBody>
          <div style={{ height: Math.max(200, 22 * preview.top_items.length) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={preview.top_items} layout="vertical"
                        margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
                <CartesianGrid stroke={t.grid.stroke} horizontal={false} />
                <XAxis type="number" tick={t.xAxis.tick} axisLine={t.xAxis.axisLine} tickLine={false}
                       tickFormatter={(v) => `${Math.round(100 * v)} %`} />
                <YAxis type="category" dataKey="item" width={160}
                       tick={{ ...t.yAxis.tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: t.cursorFill }}
                         content={<ChartTooltip rows={(p) => [
                           { key: 's', label: 'Support', value: `${(100 * p.support).toFixed(1)} %` },
                           { key: 'n', label: 'Transactions', value: p.count },
                         ]} />} />
                <Bar dataKey="support" name="Support" radius={[0, 3, 3, 0]}>
                  {preview.top_items.map((it, i) => (
                    <Cell key={it.item}
                          fill={it.support >= params.min_support ? 'var(--accent)' : 'var(--fg-subtle)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[12px] text-muted leading-relaxed">
            En couleur pleine, les éléments qui franchissent le support minimum actuel
            ({(100 * params.min_support).toFixed(1)} %). Les autres disparaîtront de la recherche.
          </p>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader aside={
          <InfoPopover ariaLabel="Comment choisir les seuils ?">
            <p className="mb-2">
              Le <strong>support</strong> est la part des transactions où la combinaison apparaît.
              Il commande le coût du calcul : trop bas, le nombre de combinaisons explose.
            </p>
            <p className="mb-2">
              La <strong>confiance</strong> est la probabilité de trouver la conclusion quand la
              condition est présente. Elle trompe seule : un élément présent partout donne une
              confiance élevée sans rien apprendre.
            </p>
            <p>
              Le <strong>lift</strong> corrige ce biais en comparant à l'indépendance. C'est la
              mesure à regarder en premier.
            </p>
          </InfoPopover>
        }>
          Seuils de recherche
        </PanelHeader>
        <PanelBody className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <NumberField
              id="min-support" label="Support minimum" suffix="%"
              value={Math.round(1000 * params.min_support) / 10}
              onChange={(v) => onParams({ ...params, min_support: v / 100 })}
              min={0.1} max={90} step={0.1}
              hint={`Suggéré : ${(100 * preview.suggested_min_support).toFixed(1)} %`}
            />
            <NumberField
              id="min-confidence" label="Confiance minimale" suffix="%"
              value={Math.round(100 * params.min_confidence)}
              onChange={(v) => onParams({ ...params, min_confidence: v / 100 })}
              min={10} max={100} step={5}
            />
            <NumberField
              id="min-lift" label="Lift minimum"
              value={params.min_lift}
              onChange={(v) => onParams({ ...params, min_lift: v })}
              min={0.5} max={5} step={0.05}
              hint="1 = indépendance"
            />
            <div>
              <Label htmlFor="max-size" hint="Le coût croît très vite au-delà de 3">
                Éléments par combinaison
              </Label>
              <Select id="max-size" value={String(params.max_size)}
                      onChange={(e) => onParams({ ...params, max_size: Number(e.target.value) })}>
                {[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button onClick={onMine} disabled={busy}>
              <Play size={15} />{busy ? 'Recherche…' : 'Chercher les règles'}
            </Button>
            <span className="text-[12px] text-muted">
              La recherche porte sur {preview.n_transactions} transaction(s).
            </span>
          </div>

          {busy && <Skeleton height={80} />}
        </PanelBody>
      </Panel>
    </div>
  )
}

function NumberField({ id, label, value, onChange, min, max, step, suffix, hint }) {
  return (
    <div>
      <Label htmlFor={id} hint={hint}>{label}{suffix ? ` (${suffix})` : ''}</Label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const next = parseFloat(e.target.value)
          if (!Number.isNaN(next)) onChange(next)
        }}
        className="w-full rounded-token border border-border bg-surface px-3 py-2 text-[13px] text-fg
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      />
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Étape 3 — règles
--------------------------------------------------------------------------- */

function RulesPanel({ result, sessionId }) {
  const t = useRechartsTheme()
  const [sort, setSort] = useState('lift')

  const rules = useMemo(() => {
    const copy = [...result.rules]
    copy.sort((a, b) => b[sort] - a[sort])
    return copy
  }, [result, sort])

  const liftBins = useMemo(() => {
    if (result.rules.length === 0) return []
    const lifts = result.rules.map((r) => r.lift)
    const min = Math.min(...lifts)
    const max = Math.max(...lifts)
    const n = 20
    const width = (max - min) / n || 1
    const bins = Array.from({ length: n }, (_, i) => ({
      center: min + width * (i + 0.5), count: 0,
    }))
    for (const l of lifts) {
      const k = Math.min(n - 1, Math.max(0, Math.floor((l - min) / width)))
      bins[k].count += 1
    }
    return bins
  }, [result])

  if (result.rules.length === 0) {
    return (
      <div className="space-y-4">
        <Alert tone="warning">{result.message_fr}</Alert>
        <Empty icon={ShoppingBasket} title="Aucune règle ne franchit les seuils"
               description="Baissez la confiance minimale avant de toucher au support : c'est elle qui filtre le plus fort." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Alert tone="neutral">{result.message_fr}</Alert>

      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">{result.n_transactions} transactions</Badge>
            <Badge tone="neutral">{result.n_itemsets} combinaisons fréquentes</Badge>
            <Badge tone="accent">{result.n_rules} règles</Badge>
          </div>
          <a
            href={api.modeling.association.exportUrl(sessionId)}
            download="regles_association.csv"
            className="inline-flex items-center justify-center gap-2 font-medium rounded-token
                       transition-all duration-token active:scale-[0.98] text-[13px] px-3.5 py-2 min-h-[36px]
                       bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <Download size={15} strokeWidth={1.9} />
            Exporter les règles
          </a>
        </CardBody>
      </Card>

      <Panel>
        <PanelHeader aside={
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] text-subtle">Trier par</span>
            {[['lift', 'lift'], ['confidence', 'confiance'], ['support', 'support']].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSort(id)}
                className={cn(
                  'px-2 py-1 rounded-token text-[11.5px] border transition-all duration-token',
                  sort === id
                    ? 'border-[var(--accent)] bg-accent-weak text-accent'
                    : 'border-border bg-surface text-muted hover:text-fg',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }>
          Règles trouvées
        </PanelHeader>
        <PanelBody className="p-0">
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-[12.5px] border-collapse">
              <thead className="sticky top-0 bg-surface-2">
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 font-medium">Si…</th>
                  <th className="py-2 px-3 font-medium">alors…</th>
                  <th className="py-2 px-3 font-medium text-right">Support</th>
                  <th className="py-2 px-3 font-medium text-right">Confiance</th>
                  <th className="py-2 px-3 font-medium text-right">Lift</th>
                  <th className="py-2 px-3 font-medium text-right">Transactions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r, i) => (
                  <tr key={i} className="border-b border-border last:border-0 hover:bg-surface-2">
                    <td className="py-2 px-3 text-fg">{r.antecedent.join(' et ')}</td>
                    <td className="py-2 px-3 text-fg font-medium">{r.consequent.join(' et ')}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-muted">
                      {(100 * r.support).toFixed(1)} %
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-muted">
                      {(100 * r.confidence).toFixed(0)} %
                    </td>
                    <td className={cn('py-2 px-3 text-right font-mono tabular-nums',
                      r.lift >= 1.2 ? 'text-fg font-semibold' : 'text-muted')}>
                      {num(r.lift, 3)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-subtle">{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-border space-y-2">
            <p className="text-[12px] text-muted leading-relaxed">{result.note_fr}</p>
            <p className="text-[12px] text-muted leading-relaxed">{result.causality_note_fr}</p>
          </div>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>Lecture de la meilleure règle</PanelHeader>
        <PanelBody>
          <p className="text-[13px] text-fg leading-relaxed">{rules[0].reading_fr}</p>
        </PanelBody>
      </Panel>

      {liftBins.length > 0 && (
        <Panel>
          <PanelHeader>Distribution du lift</PanelHeader>
          <PanelBody className="space-y-3">
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={liftBins} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
                  <CartesianGrid stroke={t.grid.stroke} vertical={false} />
                  <XAxis dataKey="center" tickFormatter={(v) => num(v, 2)}
                         tick={t.xAxis.tick} axisLine={t.xAxis.axisLine} tickLine={false} />
                  <YAxis tick={t.yAxis.tick} axisLine={false} tickLine={false} width={40} />
                  <Tooltip cursor={{ fill: t.cursorFill }}
                           content={<ChartTooltip rows={(p) => [
                             { key: 'l', label: 'Lift', value: num(p.center, 3) },
                             { key: 'n', label: 'Règles', value: p.count },
                           ]} />} />
                  <Bar dataKey="count" name="Règles" radius={[3, 3, 0, 0]} fill="var(--accent)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[12px] text-muted leading-relaxed">
              Un lift qui se masse juste au-dessus de 1 signale des cooccurrences à peine
              distinguables du hasard. Les règles qui méritent un commentaire sont celles de la
              queue droite.
            </p>
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}

function Tile({ label, value, digits = 3, hint }) {
  return (
    <Card>
      <CardBody className="py-3">
        <div className="text-[12px] text-muted">{label}</div>
        <div className="text-[20px] font-semibold text-fg tabular-nums font-mono">{num(value, digits)}</div>
        {hint && <div className="text-[11px] text-subtle">{hint}</div>}
      </CardBody>
    </Card>
  )
}
