import { ChevronDown, Plus, X } from 'lucide-react'
import { type FormEvent, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { animateEntrance } from '@/lib/motion'
import { taskTagLimit, type TaskTags } from '../../../shared/tasks'

type Props = TaskTags & {
  busy: boolean
  onAdd: (name: string) => Promise<boolean>
  onRemove: (id: number) => Promise<boolean>
}

export function TaskTags({ tags, availableTags, busy, onAdd, onRemove }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const pickerTrigger = useRef<HTMLButtonElement>(null)
  const pickerId = useId()
  const [name, setName] = useState('')
  const selectedIds = new Set(tags.map((tag) => tag.id))
  const choices = availableTags.filter((tag) => !selectedIds.has(tag.id))

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (name.trim() && await onAdd(name)) setName('')
  }

  return (
    <section className="task-tags" aria-label="Теги задачи">
      <h3>Теги</h3>
      {tags.length > 0 && (
        <ul className="task-tag-list" aria-label="Выбранные теги">
          {tags.map((tag) => (
            <li key={tag.id} className="task-tag">
              <span>{tag.name}</span>
              <button type="button" disabled={busy} aria-label={'Снять тег «' + tag.name + '»'}
                title="Снять тег с задачи" onClick={async () => {
                  if (await onRemove(tag.id)) requestAnimationFrame(() => input.current?.focus())
                }}>
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => void add(event)}>
        <fieldset className="task-tag-field" disabled={busy}>
          <Button type="button" variant="ghost" size="sm" className="task-tag-trigger" ref={pickerTrigger}
            popoverTarget={pickerId} aria-label="Сохранённые теги" title="Сохранённые теги">
            Сохранённые <ChevronDown aria-hidden="true" />
          </Button>
          <Input ref={input} aria-label="Новый тег"
            placeholder="Новый тег" value={name} maxLength={taskTagLimit}
            onChange={(event) => setName(event.target.value)} required />
          <Button type="submit" size="icon-sm" disabled={!name.trim()} aria-label="Добавить тег" title="Добавить тег">
            <Plus aria-hidden="true" />
          </Button>
        </fieldset>
      </form>
      <div className="task-tag-picker" id={pickerId} ref={picker} popover="auto"
        onToggle={(event) => {
          if (event.currentTarget.matches(':popover-open')) animateEntrance(event.currentTarget)
        }}>
        {choices.length ? (
          <ul className="task-tag-choices" aria-label="Доступные теги">
            {choices.map((tag) => (
              <li key={tag.id}>
                <button type="button" disabled={busy} title={tag.name} onClick={async () => {
                  if (await onAdd(tag.name) && picker.current) {
                    picker.current.hidePopover()
                    pickerTrigger.current?.focus()
                  }
                }}>{tag.name}</button>
              </li>
            ))}
          </ul>
        ) : <p className="task-tag-picker-empty">Нет других тегов для этой задачи.</p>}
      </div>
    </section>
  )
}
