import { type FormEvent, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Goal } from '../../../shared/goals'
import { isTaskDate, taskTextLimit, taskTitleLimit, type Task, type TaskUpdate } from '../../../shared/tasks'

type Props = {
  task: Task
  goals: Goal[]
  description: string
  busy: boolean
  blocked: boolean
  onSave: (update: TaskUpdate) => Promise<void>
  onCancel: () => void
}

export function TaskEditor({ task, goals, description, busy, blocked, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<TaskUpdate>({
    id: task.id,
    title: task.title,
    date: task.date,
    done: task.done,
    goalId: task.goalId,
    description,
  })
  const valid = draft.title.trim() && isTaskDate(draft.date)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) void onSave(draft)
  }

  return (
    <form className="task-editor" onSubmit={submit}>
      <fieldset className="task-fields" disabled={busy}>
        <label>
          Название
          <Input autoFocus value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={taskTitleLimit} required />
        </label>
        <label>
          Дата завершения задачи
          <Input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} min="1000-01-01" max="9999-12-31" required />
        </label>
        <label>
          Цель
          <select className="task-goal-select" value={draft.goalId ?? ''}
            onChange={(event) => setDraft({ ...draft, goalId: event.target.value ? Number(event.target.value) : null })}>
            <option value="">Без цели</option>
            {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
          </select>
        </label>
        <label>
          Описание
          <textarea className="task-textarea" value={draft.description} maxLength={taskTextLimit}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
        </label>
        <label className="task-completion">
          <input type="checkbox" checked={draft.done} disabled={blocked && !task.done}
            onChange={(event) => setDraft({ ...draft, done: event.target.checked })} />
          Задача выполнена
        </label>
        <div className="task-form-actions">
          <Button type="submit" disabled={!valid}>Сохранить</Button>
          <Button type="button" variant="outline" onClick={onCancel}>Отмена</Button>
        </div>
      </fieldset>
    </form>
  )
}
