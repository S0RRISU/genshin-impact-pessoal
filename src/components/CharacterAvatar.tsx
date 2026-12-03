import { useState } from 'react'
import { getLocalCharacterAvatar } from '../data/avatarPresentation'

type CharacterAvatarProps = {
  src?: string
  fallbackSrc?: string
  characterId?: string
  element?: string
  name: string
  title?: string
  className?: string
}

/** Uses only character artwork. Element icons are never used as character portraits. */
export function CharacterAvatar({ src, fallbackSrc, characterId, element, name, title, className = '' }: CharacterAvatarProps) {
  const [failedSource, setFailedSource] = useState<string>()
  const localAvatar = getLocalCharacterAvatar(characterId)
  const preferred = src && src !== failedSource ? src : undefined
  const suppliedFallback = !preferred && fallbackSrc && fallbackSrc !== failedSource ? fallbackSrc : undefined
  const local = !preferred && !suppliedFallback && localAvatar && localAvatar !== failedSource ? localAvatar : undefined
  const image = preferred ?? suppliedFallback ?? local

  return <span className={`character-avatar ${className}`} data-character-avatar="true" data-element={element?.toLowerCase()}>
    {image ? <img src={image} alt={`Retrato de ${name}`} title={title} onError={() => setFailedSource(image)} /> : <span className="character-avatar-neutral" role="img" aria-label={`Imagem indisponível para ${name}`}>◇</span>}
  </span>
}
