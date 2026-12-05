import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { defaultAppearance } from '../../shared/appearance'
import { App } from './app'
import { observeMotion } from './lib/motion'
import { applyAppearance } from './lib/appearance'
import './styles.css'

async function start() {
  let appearance = defaultAppearance
  try {
    appearance = await window.appearance.get()
  } catch (error) {
    console.error('Не удалось загрузить оформление:', error)
  }
  applyAppearance(appearance)

  const root = document.getElementById('root')!
  observeMotion(root)
  createRoot(root).render(
    <StrictMode>
      <App initialAppearance={appearance} />
    </StrictMode>,
  )
}

void start()
