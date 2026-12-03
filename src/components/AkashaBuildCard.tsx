import { useState, type CSSProperties } from 'react'
import type { ImportedAccountCharacter } from '../data/accountData'
import type { AkashaRanking } from '../data/akashaData'
import { akashaTopPercent } from '../services/akashaService'
import { formatAttribute } from '../data/overviewPresentation'
import { getRegionBackground, getTeyvatBackground } from '../data/themeConfig'
import { CharacterAvatar } from './CharacterAvatar'
import { ElementalAtmosphere } from './ElementalAtmosphere'

const STAT_LABELS: Record<string, string> = {
  maxHp: 'Vida Máxima', attack: 'ATQ', defense: 'DEF', elementalMastery: 'Proficiência Elemental',
  critRate: 'Taxa Crítica', critDmg: 'Dano Crítico', energyRecharge: 'Recarga de Energia',
  pyroBonus: 'Bônus Pyro', hydroBonus: 'Bônus Hydro', electroBonus: 'Bônus Electro',
  cryoBonus: 'Bônus Cryo', anemoBonus: 'Bônus Anemo', geoBonus: 'Bônus Geo', dendroBonus: 'Bônus Dendro',
}

function formatArtifactValue(name: string, value: number) {
  const percentage = /%|crit|cr[ií]t|recarga|bônus|bonus|taxa/i.test(name)
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: percentage ? 1 : Number.isInteger(value) ? 0 : 2 }).format(value)}${percentage && !name.includes('%') ? '%' : ''}`
}
function artifactSummary(character: ImportedAccountCharacter) {
  return (character.artifacts ?? []).slice(0, 5).map((artifact) => ({
    name: `${artifact.setName ? `${artifact.setName} · ` : ''}${artifact.slot ? `${artifact.slot.replace('EQUIP_', '')} · ` : ''}${artifact.name}`,
    level: artifact.level,
    main: artifact.mainStat ? `${artifact.mainStat.name} ${formatArtifactValue(artifact.mainStat.name, artifact.mainStat.value)}` : undefined,
    substats: artifact.substats ?? [],
    icon: artifact.iconUrl,
  }))
}
function loadCorsImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Imagem indisponível para exportação cross-origin.'))
    image.src = src
  })
}

export function AkashaBuildCard({ character, ranking, uid, nickname }: {
  character?: ImportedAccountCharacter
  ranking: AkashaRanking
  uid?: string
  nickname?: string
}) {
  const [exportState, setExportState] = useState('')
  const topPercent = akashaTopPercent(ranking)
  const stats = Object.entries(character?.stats ?? {}).filter(([key, value]) => STAT_LABELS[key] && Number.isFinite(value))
  const artifacts = character ? artifactSummary(character) : []
  const artwork = character?.costumeArtUrl ?? character?.splashArtUrl
  const scene = getRegionBackground(character?.nation) ?? getTeyvatBackground()

  async function exportPng() {
    setExportState('Preparando PNG…')
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 1440
      canvas.height = 1100
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas indisponível neste navegador.')
      const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
      gradient.addColorStop(0, '#071a3d'); gradient.addColorStop(1, '#123c64')
      context.fillStyle = gradient; context.fillRect(0, 0, canvas.width, canvas.height)
      context.strokeStyle = 'rgba(125,198,241,.5)'; context.lineWidth = 3; context.strokeRect(24, 24, 1392, 1052)
      context.fillStyle = '#f1d48d'; context.font = '600 34px Georgia'; context.fillText('TEYVAT NEXUS · AKASHA BUILD', 64, 84)
      context.fillStyle = '#ffffff'; context.font = '600 48px Georgia'; context.fillText(character?.name ?? `Personagem ${ranking.characterId}`, 64, 160)
      context.fillStyle = '#b7cce8'; context.font = '26px Arial'; context.fillText([nickname, uid ? `UID ${uid}` : undefined, character?.level !== undefined ? `Nv. ${character.level}` : undefined, character?.constellation !== undefined ? `C${character.constellation}` : undefined].filter(Boolean).join(' · ') || 'Dados de perfil indisponíveis', 64, 208)
      context.fillStyle = '#81e0fb'; context.font = 'bold 34px Arial'; context.fillText(`${ranking.leaderboard}${ranking.variant ? ` · ${ranking.variant}` : ''}${ranking.weaponName ? ` · ${ranking.weaponName}` : ''}`, 64, 270)
      context.fillStyle = '#f5d58d'; context.font = 'bold 42px Arial'; context.fillText(topPercent !== undefined ? `Top ${topPercent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` : 'Percentil indisponível', 64, 334)
      context.fillStyle = '#dce8f8'; context.font = '26px Arial'; context.fillText(ranking.ranking !== undefined && ranking.outOf !== undefined ? `Posição #${ranking.ranking.toLocaleString('pt-BR')} / ${ranking.outOf.toLocaleString('pt-BR')}` : 'Posição indisponível', 64, 382)

      let imageNote = ''
      if (artwork) {
        try {
          const image = await loadCorsImage(artwork)
          context.save(); context.beginPath(); context.rect(900, 110, 470, 650); context.clip()
          const scale = Math.min(470 / image.naturalWidth, 650 / image.naturalHeight)
          const width = image.naturalWidth * scale; const height = image.naturalHeight * scale
          context.drawImage(image, 900 + (470 - width) / 2, 110 + (650 - height) / 2, width, height)
          context.restore()
        } catch { imageNote = 'Arte omitida na exportação: o servidor não permite CORS.' }
      }
      context.fillStyle = '#eaf2ff'; context.font = '600 27px Arial'; context.fillText('Atributos importados', 64, 466)
      context.font = '23px Arial'; context.fillStyle = '#c5d6eb'
      stats.slice(0, 8).forEach(([key, value], index) => context.fillText(`${STAT_LABELS[key]}  ${formatAttribute(key, value)}`, 68 + (index % 2) * 390, 512 + Math.floor(index / 2) * 44))
      context.fillStyle = '#e9d39e'; context.font = '600 25px Arial'; context.fillText('Artefatos disponíveis', 64, 724)
      context.fillStyle = '#d2e2f5'; context.font = '18px Arial'
      for (const [index, artifact] of artifacts.entries()) {
        const y = 764 + index * 60
        context.fillText(`${artifact.name}${artifact.level !== undefined ? ` · +${artifact.level}` : ''}${artifact.main ? ` · ${artifact.main}` : ''}`, 68, y, 790)
        artifact.substats.slice(0, 4).forEach((stat, statIndex) => {
          const x = statIndex % 2 ? 455 : 68
          const lineY = y + 22 + Math.floor(statIndex / 2) * 18
          context.fillStyle = '#a9bed9'; context.font = '14px Arial'
          context.fillText(`${stat.name} · ${formatArtifactValue(stat.name, stat.value)}`, x, lineY, 390)
        })
        if (artifact.icon) {
          try { const icon = await loadCorsImage(artifact.icon); context.drawImage(icon, 850, y - 20, 42, 42) }
          catch { imageNote = 'Algumas artes foram omitidas na exportação por restrições CORS.' }
        }
      }
      if (imageNote) { context.fillStyle = '#f0c985'; context.font = '18px Arial'; context.fillText(imageNote, 64, 1060) }
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('O navegador não conseguiu gerar o PNG.')), 'image/png'))
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a'); link.href = url; link.download = `teyvat-nexus-akasha-${ranking.characterId}.png`; link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setExportState(imageNote || 'Card PNG exportado.')
    } catch (error) { setExportState(error instanceof Error ? error.message : 'Falha ao exportar o card.') }
  }

  return <section className="akasha-build-card" aria-label={`Build Akasha de ${character?.name ?? `personagem ${ranking.characterId}`}`} data-element={character?.element?.toLowerCase() ?? 'unknown'}>
    <div className="akasha-build-art" style={{ '--character-scene-image': `url("${scene}")` } as CSSProperties}>
      <ElementalAtmosphere element={character?.element} />
      <CharacterAvatar src={artwork} characterId={String(ranking.characterId)} element={character?.element} name={character?.name ?? `Personagem ${ranking.characterId}`} className="akasha-build-avatar" altKind="artwork" />
      <div><b>{character?.name ?? `Personagem ${ranking.characterId}`}</b><small>{[nickname, uid ? `UID ${uid}` : undefined, character?.level !== undefined ? `Nv. ${character.level}` : undefined, character?.constellation !== undefined ? `C${character.constellation}` : undefined].filter(Boolean).join(' · ') || 'Dados de perfil indisponíveis'}</small></div>
    </div>
    <div className="akasha-build-data">
      <header><small>LEADERBOARD AKASHA</small><h3>{ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}</h3>{ranking.weaponName && <span>Arma: {ranking.weaponName}</span>}<b>{topPercent !== undefined ? `Top ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(topPercent)}%` : 'Percentil indisponível'}{ranking.ranking !== undefined && ranking.outOf !== undefined ? ` · #${ranking.ranking.toLocaleString('pt-BR')} / ${ranking.outOf.toLocaleString('pt-BR')}` : ''}</b></header>
      <div className="akasha-build-columns"><section><h4>Atributos recebidos</h4>{stats.length ? stats.map(([key, value]) => <p key={key}><span>{STAT_LABELS[key]}</span><b>{formatAttribute(key, value)}</b></p>) : <small>Atributos não disponíveis para este personagem nas fontes importadas.</small>}{character?.weapon && <p className="akasha-build-weapon"><span>Arma equipada · {character.weapon.name}</span><b>{character.weapon.level !== undefined ? `Nv. ${character.weapon.level}` : 'Nível indisponível'}</b></p>}</section>
        <section><h4>Artefatos recebidos · {artifacts.length}/5</h4>{artifacts.length ? <div className="akasha-build-artifacts">{artifacts.map((artifact, index) => <article key={`${artifact.name}-${index}`}><div>{artifact.icon && <img src={artifact.icon} alt="" loading="lazy" />}</div><span><b>{artifact.name}</b><small>{artifact.level !== undefined ? `+${artifact.level}` : 'Nível indisponível'}{artifact.main ? ` · ${artifact.main}` : ''}</small>{artifact.substats.length > 0 && <div className="akasha-build-substats">{artifact.substats.map((stat, statIndex) => <small key={`${stat.name}-${statIndex}`}>{stat.name} · {formatArtifactValue(stat.name, stat.value)}</small>)}</div>}</span></article>)}</div> : <small>Artefatos não disponíveis nas fontes importadas.</small>}</section></div>
      <footer><button type="button" className="primary-button" onClick={() => void exportPng()}>Exportar Card (PNG)</button>{exportState && <span role="status">{exportState}</span>}</footer>
    </div>
  </section>
}
