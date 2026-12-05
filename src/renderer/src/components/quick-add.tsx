import { X } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { taskTitleLimit, type NewTask } from '../../../shared/tasks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { dateFromKey, fullDate } from '@/lib/calendar'

type QuickAddProps = {
  date: string
  saving: boolean
  onCreate: (input: NewTask) => Promise<boolean>
}

export function QuickAddForm({ date, ready, saving, onCreate, onSaved }: QuickAddProps & {
  ready: boolean
  onSaved?: () => void
}) {
  const [title, setTitle] = useState('')
  const canSubmit = ready && !saving && Boolean(title.trim())

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit || !await onCreate({ title, date })) return
    setTitle('')
    onSaved?.()
  }

  return (
    <form className="quick-add" onSubmit={(event) => void submit(event)}>
      <Input
        aria-label="Новая задача"
        placeholder="Новая задача…"
        value={title}
        maxLength={taskTitleLimit}
        readOnly={saving}
        disabled={!ready}
        onChange={(event) => setTitle(event.target.value)}
      />
      <Button type="submit" size="icon-sm" aria-label="Добавить задачу" disabled={!canSubmit}>+</Button>
    </form>
  )
}

export function QuickAddDialog({ date, saving, onCreate, error, onClose }: QuickAddProps & {
  error: string
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current?.close()

  useEffect(() => {
    const element = dialog.current
    if (!element || element.open) return
    element.showModal()
    element.querySelector('input')?.focus()
  }, [])

  return (
    <dialog ref={dialog} className="settings-dialog quick-add-dialog" id="quick-add-dialog"
      aria-labelledby="quick-add-heading" aria-describedby="quick-add-date"
      onClose={onClose} onCancel={(event) => { if (saving) event.preventDefault() }}>
      <header className="settings-header">
        <h2 id="quick-add-heading">Новая задача</h2>
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Закрыть" disabled={saving} onClick={close}>
          <X aria-hidden="true" />
        </Button>
      </header>
      <div className="settings-content">
        <p id="quick-add-date">{fullDate.format(dateFromKey(date))}</p>
        <QuickAddForm date={date} ready saving={saving} onCreate={onCreate} onSaved={close} />
        {error && <p className="quick-add-error" role="alert">{error}</p>}
      </div>
    </dialog>
  )
}
