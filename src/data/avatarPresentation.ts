const verifiedLocalAvatars: Record<string, string> = {
  '10000060': '/assets/characters/10000060/avatar.png',
  '10000126': '/assets/characters/10000126/avatar.png',
}

const elementAssetKeys: Record<string, string> = {
  hydro: 'hydro', water: 'hydro', pyro: 'pyro', fire: 'pyro', cryo: 'cryo', ice: 'cryo',
  electro: 'electro', electric: 'electro', anemo: 'anemo', wind: 'anemo', geo: 'geo', rock: 'geo', dendro: 'dendro', grass: 'dendro',
}

export function getLocalCharacterAvatar(id?: string): string | undefined {
  return id ? verifiedLocalAvatars[id] : undefined
}

export function getElementAvatarAsset(element?: string): string | undefined {
  const key = element ? elementAssetKeys[element.trim().toLowerCase()] : undefined
  return key ? `/assets/elements/${key}.png` : undefined
}

export function imageSourceIsAvailable(source: string | undefined, failedSource: string | undefined): boolean {
  return Boolean(source && source !== failedSource)
}
