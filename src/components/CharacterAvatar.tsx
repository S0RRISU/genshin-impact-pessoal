import { useState } from 'react'
type CharacterAvatarProps = {
  src?: string
  fallbackSrc?: string
  characterId?: string
  element?: string
  name: string
  title?: string
  className?: string
  altKind?: 'portrait' | 'artwork'
}

/** Uses only character artwork. Element icons are never used as character portraits. */
export function CharacterAvatar({ src, fallbackSrc, characterId, element, name, title, className = '', altKind = 'portrait' }: CharacterAvatarProps) {
  const [failedSource, setFailedSource] = useState<string>()
  const preferred = src && src !== failedSource ? src : undefined
  const suppliedFallback = !preferred && fallbackSrc && fallbackSrc !== failedSource ? fallbackSrc : undefined
  const image = preferred ?? suppliedFallback

  return <span className={`character-avatar ${className}`} data-character-avatar="true" data-character-id={characterId} data-element={element?.toLowerCase()}>
    {image ? <img src={image} alt={`${altKind === 'artwork' ? 'Arte oficial' : 'Retrato'} de ${name}`} title={title} onError={() => setFailedSource(image)} /> : <span className="character-avatar-neutral" role="img" aria-label={`Imagem indisponível para ${name}`}>◇</span>}
  </span>
}
