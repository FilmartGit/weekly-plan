import { Link2 } from 'lucide-react'
import { TaskAccordion } from '@/components/task-accordion'
import { Button } from '@/components/ui/button'
import type { FormEvent } from 'react'
import type { Task } from '../../../shared/tasks'

type Props = {
  task: Task
  sequence: Task[]
  candidates: Task[]
  busy: boolean
  onSave: (id: number | null) => void
}

export function TaskChain({ task, sequence, candidates, busy, onSave }: Props) {
  const done = sequence.filter((step) => step.done).length
  const current = sequence.findIndex((step) => !step.done)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const choice = new FormData(event.currentTarget).get('predecessor')
    onSave(choice ? Number(choice) : null)
  }

  return (
    <TaskAccordion title="Цепочка задач" icon={Link2} initiallyOpen={sequence.length > 1}
      summary={sequence.length > 1 ? (
        <span className="subtask-progress">
          <progress className="goal-progress" value={done} max={sequence.length}
            aria-label="Прогресс цепочки" aria-valuetext={done + ' из ' + sequence.length} />
          <span aria-hidden="true">{done}/{sequence.length}</span>
        </span>
      ) : undefined}>
      {sequence.length > 1 && <>
        <ol className="task-chain-steps" role="list">
          {sequence.map((step, index) => (
            <li key={step.id} aria-current={index === current ? 'step' : undefined}
              data-done={step.done || undefined} data-viewed={step.id === task.id || undefined}>
              <span>{step.title}{step.id === task.id && ' (открытая задача)'}</span>
              <span>{step.done ? 'Выполнено' : index === current ? 'Текущий этап' : 'Ожидает'}</span>
            </li>
          ))}
        </ol>
      </>}
      <form className="task-chain-form" onSubmit={save} key={task.predecessorId ?? 'none'}>
        <label>
          Выполнить после
          <select name="predecessor" defaultValue={task.predecessorId ?? ''} disabled={busy}>
            <option value="">Без предшественника</option>
            {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title} — {candidate.date}</option>)}
          </select>
        </label>
        <Button type="submit" size="sm" variant="outline" disabled={busy}>Сохранить связь</Button>
      </form>
    </TaskAccordion>
  )
}
