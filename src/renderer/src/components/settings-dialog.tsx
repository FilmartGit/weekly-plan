import { Check, Moon, Sun, X } from 'lucide-react'
import { type Ref, useState } from 'react'
import amberIcon from '../../../../agents/amber.svg?url'
import amethystIcon from '../../../../agents/amethyst.svg?url'
import cobaltIcon from '../../../../agents/cobalt.svg?url'
import emeraldIcon from '../../../../agents/emerald.svg?url'
import graphiteIcon from '../../../../agents/graphite.svg?url'
import { Button } from '@/components/ui/button'
import { themes, type Appearance, type AppearanceChange, type Theme } from '../../../shared/appearance'

const icons: Record<Theme, string> = {
  amber: amberIcon,
  amethyst: amethystIcon,
  cobalt: cobaltIcon,
  emerald: emeraldIcon,
  graphite: graphiteIcon,
}

const modes = [
  { id: 'day', label: 'Дневной', Icon: Sun },
  { id: 'night', label: 'Ночной', Icon: Moon },
] as const

type Props = {
  dialogRef: Ref<HTMLDialogElement>
  appearance: Appearance
  error: string
  onChange: (change: AppearanceChange) => void
}

function BackupControls() {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  async function run(action: 'create' | 'restore') {
    setBusy(true)
    setStatus('')
    setError('')
    try {
      if (action === 'create') {
        const saved = await window.backup.create()
        if (saved) setStatus('Копия сохранена: ' + saved)
      } else if (await window.backup.restore()) {
        setStatus('Данные восстановлены.')
      }
    } catch (cause) {
      const details = cause instanceof Error ? cause.message.replace(/^.*?: Error: /, '') : ''
      const message = action === 'create' ? 'Не удалось создать резервную копию.' : 'Не удалось восстановить данные.'
      setError(details ? message + ' ' + details : message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="settings-group settings-backup" disabled={busy}>
      <legend>Данные</legend>
      <div className="settings-backup-actions">
        <Button type="button" variant="outline" size="sm" onClick={() => void run('create')}>Создать резервную копию</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void run('restore')}>Восстановить из копии</Button>
      </div>
      {(busy || status) && <p role="status">{busy ? 'Подождите…' : status}</p>}
      {error && <p className="settings-error" role="alert">{error}</p>}
    </fieldset>
  )
}

export function SettingsDialog({ dialogRef, appearance, error, onChange }: Props) {
  return (
    <dialog id="settings-dialog" className="settings-dialog" ref={dialogRef} closedby="any"
      aria-labelledby="settings-heading">
      <header className="settings-header">
        <h2 id="settings-heading">Персонализация</h2>
        <form method="dialog">
          <Button type="submit" variant="ghost" size="icon" aria-label="Закрыть окно персонализации" autoFocus>
            <X strokeWidth={1.5} aria-hidden="true" />
          </Button>
        </form>
      </header>

      <div className="settings-content">
        <fieldset className="settings-group">
          <legend>Тема приложения</legend>
          <div className="settings-themes">
            {themes.map(({ id, label }) => (
              <label className="settings-option settings-theme" key={id}>
                <input className="sr-only" type="radio" name="settings-theme" value={id}
                  checked={id === appearance.theme} onChange={() => onChange({ theme: id })} />
                <img src={icons[id]} alt="" width={52} height={52} />
                <span>{label}</span>
                <Check className="settings-theme-check" size={14} aria-hidden="true" />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="settings-group">
          <legend>Режим</legend>
          <div className="settings-modes">
            {modes.map(({ id, label, Icon }) => (
              <label className="settings-option settings-mode" key={id}>
                <input className="sr-only" type="radio" name="settings-mode" value={id}
                  checked={id === appearance.mode} onChange={() => onChange({ mode: id })} />
                <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="settings-checkboxes" aria-label="Анимация">
          <label className="settings-checkbox">
            <input type="checkbox" checked={appearance.animations}
              onChange={(event) => onChange({ animations: event.target.checked })} />
            Включить анимацию
          </label>
          <label className="settings-checkbox">
            <input type="checkbox" checked={appearance.confetti} disabled={!appearance.animations}
              onChange={(event) => onChange({ confetti: event.target.checked })} />
            Показывать конфетти при завершении задачи
          </label>
        </fieldset>
        <BackupControls />
        {error && <p className="settings-error" role="alert">{error}</p>}
      </div>
    </dialog>
  )
}
