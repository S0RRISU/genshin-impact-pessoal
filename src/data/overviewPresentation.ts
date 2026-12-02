import type { ImportedAccountCharacter } from './accountData'

const percentageStats = new Set([
  'critRate', 'critDmg', 'energyRecharge',
  'hydroBonus', 'pyroBonus', 'electroBonus', 'cryoBonus',
  'anemoBonus', 'geoBonus', 'dendroBonus',
])

export function formatAttribute(key: string, rawValue: number): string {
  const isPercentage = percentageStats.has(key)
  const displayValue = isPercentage ? rawValue * 100 : rawValue
  const fractionDigits = isPercentage ? 1 : Number.isInteger(rawValue) ? 0 : 2
  const formatted = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: isPercentage ? 1 : 0,
    maximumFractionDigits: fractionDigits,
  }).format(displayValue)

  return isPercentage ? `${formatted}%` : formatted
}

export function resolveSelectedCharacter(
  characters: ImportedAccountCharacter[],
  selectedId: string | null,
): ImportedAccountCharacter | null {
  return characters.find((character) => character.id === selectedId) ?? null
}
