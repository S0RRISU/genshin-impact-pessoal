import { useMemo, useState } from 'react'
import { BUILD_HISTORY_SLOTS, compareStatFields, diffBuildSnapshots } from '../data/buildHistory'
import type { ArtifactSlot, BuildArtifact, BuildSnapshot, BuildWeapon, FieldPresence } from '../data/buildHistory'

const slotLabels: Record<ArtifactSlot, string> = {
  flower: 'Flor', plume: 'Pluma', sands: 'Areias', goblet: 'Cálice', circlet: 'Tiara',
}
const statLabels: Record<string, string> = {
  maxHp: 'Vida Máxima', attack: 'ATQ', defense: 'DEF', elementalMastery: 'Proficiência Elemental',
  critRate: 'Taxa Crítica', critDmg: 'Dano Crítico', energyRecharge: 'Recarga de Energia',
  hydroBonus: 'Bônus Hydro', pyroBonus: 'Bônus Pyro', electroBonus: 'Bônus Electro', cryoBonus: 'Bônus Cryo',
  anemoBonus: 'Bônus Anemo', geoBonus: 'Bônus Geo', dendroBonus: 'Bônus Dendro', physicalBonus: 'Bônus Físico',
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(date) : 'Data indisponível'
}

function presenceText<T extends { name?: string; level?: number }>(value: FieldPresence<T>, kind: string): string {
  if (value.status === 'unavailable') return 'Indisponível na captura'
  if (value.status === 'unequipped') return 'Slot vazio'
  return `${value.value.name ?? kind}${value.value.level !== undefined ? ` · Nv. ${value.value.level}` : ''}`
}

function weaponText(value: FieldPresence<BuildWeapon>): string {
  if (value.status !== 'present') return presenceText(value, 'Arma')
  const weapon = value.value
  return [weapon.name, weapon.level !== undefined ? `Nv. ${weapon.level}` : undefined, weapon.refinement !== undefined ? `R${weapon.refinement}` : undefined,
    weapon.baseAttack !== undefined ? `ATQ ${weapon.baseAttack}` : undefined, `ID ${weapon.id}`].filter(Boolean).join(' · ')
}

function artifactText(value: FieldPresence<BuildArtifact>, kind: string): string {
  if (value.status !== 'present') return presenceText(value, kind)
  const artifact = value.value
  const main = artifact.mainStat ? `${artifact.mainStat.name} ${artifact.mainStat.value}` : undefined
  const subs = artifact.substats?.length ? artifact.substats.map((stat) => `${stat.name} ${stat.value}`).join(', ') : undefined
  return [artifact.name, artifact.level !== undefined ? `+${artifact.level}` : undefined, artifact.setName, main, subs, `ID ${artifact.id}`].filter(Boolean).join(' · ')
}

function talentText(value: FieldPresence<Record<string, number>>): string {
  return value.status === 'present'
    ? Object.entries(value.value).map(([id, level]) => `${id}: ${level}`).join(' · ')
    : value.status === 'unequipped' ? 'Slot vazio' : 'Indisponível na captura'
}

function snapshotLabel(snapshot: BuildSnapshot, index: number): string {
  return `Captura ${index + 1} · ${formatTime(snapshot.capturedAt)}`
}

function statComparisonLabel(status: ReturnType<typeof compareStatFields>['status']): string {
  if (status === 'unchanged') return 'Sem alteração'
  if (status === 'changed') return 'Valor alterado'
  if (status === 'no_longer_available') return 'Valor deixou de estar disponível'
  if (status === 'newly_available') return 'Valor passou a estar disponível'
  return 'Indisponível'
}

export function BuildHistory({ snapshots, storageError }: { snapshots: BuildSnapshot[]; storageError: boolean }) {
  const ordered = useMemo(() => [...snapshots].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt)), [snapshots])
  const [beforeId, setBeforeId] = useState('')
  const [afterId, setAfterId] = useState('')
  const selectedBeforeId = ordered.some((row) => row.id === beforeId) ? beforeId : ordered[0]?.id ?? ''
  const selectedAfterId = ordered.some((row) => row.id === afterId) ? afterId : ordered.at(-1)?.id ?? ''
  const before = ordered.find((row) => row.id === selectedBeforeId)
  const after = ordered.find((row) => row.id === selectedAfterId)
  const diff = before && after ? diffBuildSnapshots(before, after) : undefined

  return <section className="build-history panel" aria-labelledby="build-history-title">
    <div className="build-history-heading">
      <div><div className="sheet-section-label">EVOLUÇÃO REGISTRADA</div><h2 id="build-history-title">Histórico de builds</h2></div>
      <span>{ordered.length} {ordered.length === 1 ? 'captura' : 'capturas'}</span>
    </div>
    {storageError && <p className="build-history-warning" role="status">Não foi possível ler ou salvar o histórico local. A atualização Enka continua disponível; confira o armazenamento do navegador.</p>}
    {!ordered.length ? <div className="build-history-empty"><b>Nenhuma captura registrada</b><p>O histórico começa após uma atualização Enka manual concluída com sucesso. Consultas e dados carregados do cache não criam capturas.</p></div> : <>
      <ol className="build-history-timeline" aria-label="Capturas de build">
        {ordered.map((snapshot, index) => <li key={snapshot.id}><span className="build-history-dot" aria-hidden="true" /><div><b>{snapshotLabel(snapshot, index)}</b><small>Arma: {weaponText(snapshot.weapon)} · {Object.values(snapshot.artifacts).filter((field) => field.status === 'present').length}/5 artefatos disponíveis</small></div></li>)}
      </ol>
      {ordered.length > 1 && <div className="build-history-comparison">
        <div className="build-history-selects">
          <label>Captura base<select value={selectedBeforeId} onChange={(event) => setBeforeId(event.target.value)}>{ordered.map((snapshot, index) => <option value={snapshot.id} key={snapshot.id}>{snapshotLabel(snapshot, index)}</option>)}</select></label>
          <label>Comparar com<select value={selectedAfterId} onChange={(event) => setAfterId(event.target.value)}>{ordered.map((snapshot, index) => <option value={snapshot.id} key={snapshot.id}>{snapshotLabel(snapshot, index)}</option>)}</select></label>
        </div>
        {diff && <div className="build-history-diff">
          <DiffRow label="Arma" before={weaponText(diff.weapon.before)} after={weaponText(diff.weapon.after)} changed={diff.weapon.changed} />
          {BUILD_HISTORY_SLOTS.map((slot) => <DiffRow key={slot} label={slotLabels[slot]} before={artifactText(diff.artifacts[slot].before, 'Artefato')} after={artifactText(diff.artifacts[slot].after, 'Artefato')} changed={diff.artifacts[slot].changed} />)}
          {Object.entries(diff.stats).map(([key, values]) => {
            const comparison = compareStatFields(values.before, values.after)
            return <DiffRow key={key} label={statLabels[key] ?? key} before={values.before.status === 'present' ? String(values.before.value) : 'Indisponível'} after={values.after.status === 'present' ? String(values.after.value) : 'Indisponível'} changed={comparison.status === 'changed'} delta={comparison.status === 'changed' ? comparison.delta : undefined} statusMessage={statComparisonLabel(comparison.status)} />
          })}
          <DiffRow label="Talentos (IDs Enka)" before={talentText(diff.talents.before)} after={talentText(diff.talents.after)} changed={diff.talents.changed} />
        </div>}
      </div>}
      {ordered.length === 1 && <p className="build-history-single">Uma segunda captura distinta será necessária para comparar mudanças.</p>}
      <small className="build-history-source">Origem das capturas · Enka.Network · armazenamento local separado por UID</small>
    </>}
  </section>
}

function DiffRow({ label, before, after, changed, delta, statusMessage }: { label: string; before: string; after: string; changed: boolean; delta?: number; statusMessage?: string }) {
  return <div className="build-diff-row"><b>{label}</b><span>{before}</span><span>{after}</span>{delta !== undefined && <strong>{delta > 0 ? '+' : ''}{delta}</strong>}{delta === undefined && <small>{statusMessage ?? (changed ? 'Alterado' : 'Sem alteração')}</small>}</div>
}
