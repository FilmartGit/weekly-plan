import type { Task } from '../../../shared/tasks'

type Props = {
  task: Task
  busy: boolean
  blocker?: Task
  onToggle: (trigger: HTMLButtonElement) => void
}

export function TaskStatusButton({ task, busy, blocker, onToggle }: Props) {
  const blocked = !task.done && blocker
  const label = blocked ? 'Сначала завершите: ' + blocked.title : task.done ? 'Вернуть в работу' : 'Отметить выполненной'
  return (
    <button type="button" className="task-status-button"
      aria-label={'Выполнение задачи: ' + task.title} aria-pressed={task.done}
      aria-disabled={busy || Boolean(blocked) || undefined} title={label}
      onClick={(event) => { if (!busy && !blocked) onToggle(event.currentTarget) }}>
      <span className="task-status" aria-hidden="true">{task.done && '✓'}</span>
    </button>
  )
}
