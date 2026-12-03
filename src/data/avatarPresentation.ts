const elementAssetKeys: Record<string, string> = {
  hydro: 'hydro', water: 'hydro', pyro: 'pyro', fire: 'pyro', cryo: 'cryo', ice: 'cryo',
  electro: 'electro', electric: 'electro', anemo: 'anemo', wind: 'anemo', geo: 'geo', rock: 'geo', dendro: 'dendro', grass: 'dendro',
}

export function getLocalCharacterAvatar(id?: string): string | undefined {
  void id
  return undefined
}

export function getElementAvatarAsset(element?: string): string | undefined {
  const key = element ? elementAssetKeys[element.trim().toLowerCase()] : undefined
  return key ? `/assets/elements/${key}.png` : undefined
}

export function imageSourceIsAvailable(source: string | undefined, failedSource: string | undefined): boolean {
  return Boolean(source && source !== failedSource)
}
