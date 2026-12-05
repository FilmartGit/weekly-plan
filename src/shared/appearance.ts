export const themes = [
  { id: 'emerald', label: 'Изумруд' },
  { id: 'cobalt', label: 'Кобальт' },
  { id: 'amethyst', label: 'Аметист' },
  { id: 'amber', label: 'Янтарь' },
  { id: 'graphite', label: 'Графит' },
] as const

export type Theme = (typeof themes)[number]['id']
export type Mode = 'day' | 'night'
export type Appearance = { theme: Theme; mode: Mode; confetti: boolean; animations: boolean }
export type AppearanceChange = { theme: Theme } | { mode: Mode } | { confetti: boolean } | { animations: boolean }

export const defaultAppearance: Appearance = { theme: 'emerald', mode: 'day', confetti: true, animations: true }

export function isTheme(value: unknown): value is Theme {
  return themes.some(({ id }) => id === value)
}

export function isMode(value: unknown): value is Mode {
  return value === 'day' || value === 'night'
}

export const appearanceChannels = {
  get: 'appearance:get',
  change: 'appearance:change',
} as const

export type AppearanceApi = {
  get(): Promise<Appearance>
  change(change: AppearanceChange): Promise<Appearance>
}
