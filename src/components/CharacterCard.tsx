import type { ImportedAccountCharacter } from '../data/accountData'
import { CharacterAvatar } from './CharacterAvatar'
import { characterGalleryOrigin } from '../data/characterGallery'

export function CharacterCard({ character, selected, onSelect }: { character: ImportedAccountCharacter; selected: boolean; onSelect: () => void }) {
  const origin = characterGalleryOrigin(character)
  const originLabel = origin === 'enka-build' ? 'Build Enka' : origin === 'hoyolab-base' ? 'Base HoYoLAB' : origin === 'enka-showcase' ? 'Showcase Enka' : 'Origem indisponível'
  return <button type="button" className={`nexus-character-card${selected ? ' selected' : ''}`} data-element={character.element?.toLowerCase() ?? 'unknown'} onClick={onSelect} aria-pressed={selected}>
    <CharacterAvatar src={character.avatarUrl} characterId={character.id} element={character.element} name={character.name} title={character.assetSources?.avatar} className="nexus-character-card-avatar" />
    <span className="nexus-character-card-copy"><b>{character.name}</b><small>{character.level !== undefined ? `Nv. ${character.level}` : 'Nível indisponível'}{character.element ? ` · ${character.element}` : ''}{character.constellation !== undefined ? ` · C${character.constellation}` : ''}</small><small>{originLabel}{character.rarity !== undefined ? <> · <span className={`rarity-stars rarity-${character.rarity}`}>{character.rarity}★</span></> : ''}</small></span>
  </button>
}
