import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { app, nativeTheme, type BrowserWindow } from 'electron'
import { defaultAppearance, isMode, isTheme, type Appearance, type Theme } from '../shared/appearance'
import amberIcon from './icons/amber.png?asset'
import amethystIcon from './icons/amethyst.png?asset'
import cobaltIcon from './icons/cobalt.png?asset'
import emeraldIcon from './icons/emerald.png?asset'
import graphiteIcon from './icons/graphite.png?asset'

const icons: Record<Theme, string> = {
  amber: amberIcon,
  amethyst: amethystIcon,
  cobalt: cobaltIcon,
  emerald: emeraldIcon,
  graphite: graphiteIcon,
}

const launcherName = 'weekly-plan.desktop'

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

function writeAtomically(file: string, contents: string | Buffer, mode = 0o600): void {
  const temporary = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, contents, { flag: 'wx', mode, flush: true })
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
}

function appearanceFile(): string {
  return join(app.getPath('userData'), 'appearance.json')
}

export function loadAppearance(): Appearance {
  try {
    const saved: unknown = JSON.parse(readFileSync(appearanceFile(), 'utf8'))
    if (saved && typeof saved === 'object') {
      const animations = 'animations' in saved && typeof saved.animations === 'boolean'
        ? saved.animations : defaultAppearance.animations
      return {
        theme: 'theme' in saved && isTheme(saved.theme) ? saved.theme : defaultAppearance.theme,
        mode: 'mode' in saved && isMode(saved.mode) ? saved.mode : defaultAppearance.mode,
        animations,
        confetti: animations && ('confetti' in saved && typeof saved.confetti === 'boolean'
          ? saved.confetti : defaultAppearance.confetti),
      }
    }
  } catch (error) {
    if (!isMissing(error)) console.error('Не удалось прочитать оформление:', error)
  }
  return defaultAppearance
}

export function changeAppearance(current: Appearance, change: unknown): Appearance {
  if (!change || typeof change !== 'object') throw new Error('Некорректные параметры оформления.')
  const theme = 'theme' in change ? change.theme : current.theme
  const mode = 'mode' in change ? change.mode : current.mode
  const requestedConfetti = 'confetti' in change ? change.confetti : current.confetti
  const animations = 'animations' in change ? change.animations : current.animations
  if (!isTheme(theme) || !isMode(mode) || typeof requestedConfetti !== 'boolean' || typeof animations !== 'boolean') throw new Error('Некорректная тема или режим.')
  const confetti = animations && requestedConfetti
  if (theme === current.theme && mode === current.mode && confetti === current.confetti && animations === current.animations) return current

  const next = { theme, mode, confetti, animations }
  const file = appearanceFile()
  mkdirSync(dirname(file), { recursive: true })
  writeAtomically(file, JSON.stringify(next) + '\n')
  return next
}

export function themeIcon(theme: Theme): string {
  return icons[theme]
}

function updateLinuxLaunchers(theme: Theme): void {
  const home = app.getPath('home')
  const desktop = app.getPath('desktop')
  const dataHome = process.env.XDG_DATA_HOME ?? ''
  const launchers = [join(isAbsolute(dataHome) ? dataHome : join(home, '.local/share'), 'applications', launcherName)]
  if (desktop !== home) launchers.push(join(desktop, launcherName))

  // GNOME uses the desktop entry for the launcher and Dock icon, even when the window has its own icon.
  const iconPath = join(app.getPath('userData'), 'icons', theme + '.png')
  const iconLine = 'Icon=' + iconPath.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('\r', '\\r').replaceAll('\t', '\\t')
  let iconReady = false
  for (const launcher of launchers) {
    try {
      const file = lstatSync(launcher)
      if (!file.isFile()) continue
      const contents = readFileSync(launcher, 'utf8')
      if (!/^StartupWMClass=weekly-plan\r?$/m.test(contents) || !/^Icon=/m.test(contents)) continue

      if (!iconReady) {
        mkdirSync(dirname(iconPath), { recursive: true })
        const icon = readFileSync(themeIcon(theme))
        const installedIcon = lstatSync(iconPath, { throwIfNoEntry: false })
        if (!installedIcon?.isFile() || !icon.equals(readFileSync(iconPath))) {
          writeAtomically(iconPath, icon, 0o644)
        }
        iconReady = true
      }

      const updated = contents.replace(/^Icon=[^\r\n]*/m, () => iconLine)
      if (updated !== contents) writeAtomically(launcher, updated, file.mode & 0o777)
    } catch (error) {
      if (!isMissing(error)) console.error('Не удалось обновить значок ярлыка:', launcher, error)
    }
  }
}

export function applyAppearance(appearance: Appearance, window: BrowserWindow | null, themeChanged: boolean): void {
  nativeTheme.themeSource = appearance.mode === 'night' ? 'dark' : 'light'
  if (!themeChanged) return

  if (process.platform === 'darwin') {
    app.dock?.setIcon(themeIcon(appearance.theme))
  } else {
    window?.setIcon(themeIcon(appearance.theme))
    if (process.platform === 'linux') updateLinuxLaunchers(appearance.theme)
  }
}
