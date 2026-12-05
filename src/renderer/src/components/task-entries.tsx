import { Clock, ListChecks, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { TaskAccordion } from '@/components/task-accordion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { entryTimestamp } from '@/lib/calendar'
import { taskTextLimit, type EntryKind, type NewEntry, type TaskEntry } from '../../../shared/tasks'

type Kind = Exclude<EntryKind, 'note'>

const labels = {
  subtask: { title: 'Подзадачи', input: 'Новая подзадача', add: 'Добавить подзадачу' },
  time: { title: 'Учёт времени', input: 'Примечание к записи (необязательно)', add: 'Записать время' },
} satisfies Record<Kind, { title: string; input: string; add: string }>

function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return rest + ' мин'
  return hours + ' ч' + (rest ? ' ' + rest + ' мин' : '')
}

type Props = {
  kind: Kind
  taskId: number
  entries: TaskEntry[]
  busy: boolean
  onAdd: (entry: NewEntry) => Promise<boolean>
  onToggle: (id: number, done: boolean) => void
  onRemove: (entry: TaskEntry, label: string, trigger: HTMLButtonElement) => void
}

export function TaskEntries({ kind, taskId, entries, busy, onAdd, onToggle, onRemove }: Props) {
  const [text, setText] = useState('')
  const [time, setTime] = useState('')
  const content = labels[kind]
  const minutes = Number(time)
  const valid = kind === 'time' ? Number.isSafeInteger(minutes) && minutes > 0 : Boolean(text.trim())
  const completed = entries.filter((entry) => entry.done).length
  const progress = completed + '/' + entries.length

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) return
    const entry = kind === 'time' ? { taskId, kind, text, minutes } as const : { taskId, kind, text }
    if (await onAdd(entry)) {
      setText('')
      setTime('')
    }
  }

  return (
    <TaskAccordion title={content.title} icon={kind === 'time' ? Clock : ListChecks}
      summary={kind === 'time' ? duration(entries.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0))
        : <span className="subtask-progress">
            <progress className="goal-progress" value={completed} max={entries.length || 1}
              aria-label="Прогресс подзадач" aria-valuetext={completed + ' из ' + entries.length} />
            <span aria-hidden="true">{progress}</span>
          </span>}>
      {entries.length > 0 && (
        <ul className="task-entry-list detail-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              {kind === 'subtask' ? (
                <div className="task-item-row">
                  <label className="task-completion">
                    <input type="checkbox" checked={entry.done} disabled={busy}
                      onChange={(event) => onToggle(entry.id, event.target.checked)} />
                    <span>{entry.text}</span>
                  </label>
                  <Button variant="ghost" size="icon-sm" className="task-delete-button" disabled={busy}
                    aria-label={'Удалить подзадачу: ' + entry.text} title="Удалить подзадачу"
                    onClick={(event) => onRemove(entry, entry.text, event.currentTarget)}>
                    <Trash2 strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <div className="task-item-row">
                  <div>
                    <div className="task-time-meta">
                      <strong>{duration(entry.minutes ?? 0)}</strong>
                      <time className="task-meta" dateTime={entry.createdAt}>{entryTimestamp.format(new Date(entry.createdAt))}</time>
                    </div>
                    {entry.text && <p className="task-entry-text">{entry.text}</p>}
                  </div>
                  <Button variant="ghost" size="icon-sm" className="task-delete-button" disabled={busy}
                    aria-label="Удалить запись времени" title="Удалить запись времени"
                    onClick={(event) => onRemove(entry, duration(entry.minutes ?? 0) + ' · ' +
                      entryTimestamp.format(new Date(entry.createdAt)), event.currentTarget)}>
                    <Trash2 strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => void add(event)}>
        {kind === 'subtask' ? (
          <fieldset className="task-inline-add" disabled={busy}>
            <Input aria-label={content.input} placeholder={content.input} value={text}
              maxLength={taskTextLimit} required onChange={(event) => setText(event.target.value)} />
            <Button type="submit" size="icon-sm" disabled={!valid} aria-label={content.add} title={content.add}>
              <Plus aria-hidden="true" />
            </Button>
          </fieldset>
        ) : (
          <fieldset className="entry-fields" disabled={busy}>
            <div className="task-inline-add">
              <Input aria-label="Минуты" placeholder="Минуты" type="number" min="1" step="1" required value={time}
                onChange={(event) => setTime(event.target.value)} />
              <Button type="submit" size="icon-sm" disabled={!valid} aria-label={content.add} title={content.add}>
                <Plus aria-hidden="true" />
              </Button>
            </div>
            <label>
              {content.input}
              <Input value={text} maxLength={taskTextLimit} onChange={(event) => setText(event.target.value)} />
            </label>
          </fieldset>
        )}
      </form>
    </TaskAccordion>
  )
}
