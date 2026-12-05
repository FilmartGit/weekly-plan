import type { Appearance } from '../../../shared/appearance'

export function applyAppearance({ theme, mode, animations }: Appearance): void {
  const { dataset } = document.documentElement
  if (!animations && dataset.animations === 'on') {
    document.getAnimations().forEach((animation) => animation.cancel())
  }
  dataset.theme = theme
  dataset.mode = mode
  dataset.animations = animations ? 'on' : 'off'
}
