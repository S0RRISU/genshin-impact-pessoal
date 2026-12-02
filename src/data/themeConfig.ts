import type { ImportedAccountCharacter } from './accountData'

export type ElementColors = { accent: string; glow: string }

export const elementTheme: Record<string, ElementColors> = {
  hydro: { accent: '#58c8ff', glow: 'rgba(42, 160, 255, .22)' },
  pyro: { accent: '#ff765c', glow: 'rgba(255, 91, 65, .2)' },
  electro: { accent: '#c896ff', glow: 'rgba(171, 112, 255, .2)' },
  cryo: { accent: '#9eeaff', glow: 'rgba(114, 215, 255, .2)' },
  anemo: { accent: '#71dfc2', glow: 'rgba(70, 214, 180, .18)' },
  geo: { accent: '#f1c25e', glow: 'rgba(238, 174, 50, .18)' },
  dendro: { accent: '#9bdb62', glow: 'rgba(127, 209, 70, .18)' },
}

export function getElementColors(element?: string): ElementColors | undefined {
  return element ? elementTheme[element.trim().toLowerCase()] : undefined
}

export const regionBackground: Record<string, string> = {
  mondstadt: '/assets/regions/mondstadt/background.webp',
  liyue: '/assets/regions/liyue/background.webp',
  inazuma: '/assets/regions/inazuma/background.webp',
  sumeru: '/assets/regions/sumeru/background.webp',
  fontaine: '/assets/regions/fontaine/background.webp',
  natlan: '/assets/regions/natlan/background.webp',
  'nod-krai': '/assets/regions/nodkrai/background.webp',
  snezhnaya: '/assets/regions/snezhnaya/background.webp',
  teyvat: '/assets/regions/teyvat/background.webp',
}

export function getRegionBackground(nation?: string): string | undefined {
  return nation ? regionBackground[nation.trim().toLowerCase()] : undefined
}

export function getTeyvatBackground(): string {
  return regionBackground.teyvat
}

export function getCharacterAssets(character?: ImportedAccountCharacter | null) {
  return {
    characterAvatar: character?.avatarUrl,
    characterSplashArt: character?.splashArtUrl,
  }
}

export function getRegionalOverlay(element?: string): ElementColors | undefined {
  return getElementColors(element)
}
