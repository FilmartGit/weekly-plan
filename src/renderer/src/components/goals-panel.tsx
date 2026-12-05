import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { type FormEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TaskStatusButton } from '@/components/task-status-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { dateFromKey, longDate } from '@/lib/calendar'
import { goalColors, goalTitleLimit, type Goal, type SelectableGoalColor } from '../../../shared/goals'
import { isTaskDate, taskTitleLimit, type NewTask, type Task } from '../../../shared/tasks'

const tabs = [
  { id: 'current', label: 'Текущие цели', empty: 'Пока нет текущих целей.' },
  { id: 'archive', label: 'Архив', empty: 'Пока нет завершённых целей.' },
] as const

type Props = {
  goals: Goal[]
  tasks: Task[]
  blockers: ReadonlyMap<number, Task>
  selectedDate: string
  busy: boolean
  loadState: 'loading' | 'ready' | 'error'
  onRetry: () => void
  onAddGoal: (title: string) => Promise<boolean>
  onSetColor: (id: number, color: SelectableGoalColor) => Promise<boolean>
  onRemoveGoal: (goal: Goal, card: HTMLDetailsElement | null) => Promise<boolean>
  onAddTask: (input: NewTask) => Promise<boolean>
  onOpenTask: (task: Task, trigger: HTMLButtonElement) => void
  onToggleTask: (task: Task) => Promise<boolean>
}

type CardProps = Pick<Props, 'selectedDate' | 'busy' | 'blockers' | 'onAddTask' | 'onOpenTask' | 'onRemoveGoal' | 'onSetColor'> & {
  goal: Goal
  tasks: Task[]
  completed: number
  onToggleTask: (task: Task, trigger: HTMLButtonElement) => void
}

function GoalCard({ goal, tasks, blockers, completed, selectedDate, busy, onAddTask, onOpenTask, onToggleTask, onRemoveGoal, onSetColor }: CardProps) {
  const [title, setTitle] = useState('')
  const [draftDate, setDraftDate] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const card = useRef<HTMLDetailsElement>(null)
  const deleteTrigger = useRef<HTMLButtonElement>(null)
  const date = draftDate ?? selectedDate
  const total = tasks.length
  const percent = total ? Math.floor(completed * 100 / total) : 0
  const progress = total ? completed + ' из ' + total : 'Нет задач'

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (title.trim() && isTaskDate(date) && await onAddTask({ title, date, goalId: goal.id })) setTitle('')
  }

  return (
    <details ref={card} className="goal-card" data-goal-color={goal.color}>
      <summary>
        <span className="goal-card-heading">
          <span>{goal.title}</span>
          <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
        </span>
        <span className="goal-progress-text"><span>{progress}</span><strong>{percent}%</strong></span>
        <progress className="goal-progress" value={completed} max={total || 1}
          aria-label={'Прогресс цели: ' + goal.title} aria-valuetext={progress + ', ' + percent + '%'} />
      </summary>
      <div className="goal-card-content">
        <div className="goal-card-section">
          <div className="goal-color-header" aria-hidden="true">Цвет цели</div>
          <fieldset className="goal-colors" disabled={confirming}>
            <legend className="sr-only">Цвет цели</legend>
            <div>
              {goalColors.map(({ id, label }) => (
                <input key={id} type="radio" name={'goal-color-' + goal.id} value={id} checked={goal.color === id}
                  aria-label={label} title={label} data-goal-color={id} onChange={() => {
                    if (!busy) void onSetColor(goal.id, id)
                  }} />
              ))}
            </div>
          </fieldset>
        </div>
        {tasks.length > 0 && (
          <div className="goal-card-section">
            <ul className="goal-task-list">
              {tasks.map((task) => (
                <li className="task-list-item" key={task.id}>
                  <TaskStatusButton task={task} busy={busy} blocker={blockers.get(task.id)} onToggle={(trigger) => onToggleTask(task, trigger)} />
                  <button className="goal-task" type="button" onClick={(event) => onOpenTask(task, event.currentTarget)}>
                    {task.done && <span className="sr-only">Выполнено: </span>}
                    <span className="goal-task-title" title={task.title}>{task.title}</span>
                    <time dateTime={task.date}>{longDate.format(dateFromKey(task.date))}</time>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <form className="goal-card-section" onSubmit={(event) => void addTask(event)}>
          <fieldset className="goal-task-form" disabled={busy || confirming}>
            <div className="task-inline-add">
              <Input aria-label="Название задачи цели" placeholder="Новая задача…" value={title}
                maxLength={taskTitleLimit} onChange={(event) => setTitle(event.target.value)} required />
              <Button type="submit" size="icon-sm" disabled={!title.trim() || !isTaskDate(date)}
                aria-label="Добавить задачу" title="Добавить задачу">
                <Plus strokeWidth={1.5} aria-hidden="true" />
              </Button>
            </div>
            <label>
              Дата завершения задачи
              <Input type="date" value={date} min="1000-01-01" max="9999-12-31" required
                onChange={(event) => setDraftDate(event.target.value)} />
            </label>
          </fieldset>
        </form>
        <footer className="goal-card-section goal-card-footer">
          {confirming ? (
            <div className="goal-remove">
              <p>Удалить цель? Её задачи останутся в плане.</p>
              <div className="task-form-actions">
                <Button variant="outline" size="sm" disabled={busy} autoFocus onClick={() => {
                  setConfirming(false)
                  requestAnimationFrame(() => deleteTrigger.current?.focus())
                }}>Отмена</Button>
                <Button variant="destructive" size="sm" disabled={busy} onClick={() => void onRemoveGoal(goal, card.current)}>Удалить</Button>
              </div>
            </div>
          ) : (
            <Button type="button" ref={deleteTrigger} className="goal-delete" variant="ghost" size="sm"
              disabled={busy} aria-label={'Удалить цель: ' + goal.title} onClick={() => setConfirming(true)}>
              <Trash2 strokeWidth={1.5} aria-hidden="true" /> Удалить цель
            </Button>
          )}
        </footer>
      </div>
    </details>
  )
}

export function GoalsPanel({ goals, tasks, blockers, selectedDate, busy, loadState, onRetry, onAddGoal, onAddTask, onOpenTask, onToggleTask, onRemoveGoal, onSetColor }: Props) {
  const [title, setTitle] = useState('')
  const tabList = useRef<HTMLDivElement>(null)
  const statusTrigger = useRef<HTMLButtonElement>(null)
  const grouped = useMemo(() => {
    const tasksByGoal = new Map<number, { tasks: Task[]; completed: number }>()
    for (const task of tasks) {
      if (task.goalId === null) continue
      let group = tasksByGoal.get(task.goalId)
      if (!group) {
        group = { tasks: [], completed: 0 }
        tasksByGoal.set(task.goalId, group)
      }
      group.tasks.push(task)
      group.completed += Number(task.done)
    }

    type GoalProgress = Pick<CardProps, 'goal' | 'tasks' | 'completed'>
    const byTab = { current: [] as GoalProgress[], archive: [] as GoalProgress[] }
    for (const goal of goals) {
      const { tasks: items, completed } = tasksByGoal.get(goal.id) ?? { tasks: [], completed: 0 }
      const tab = items.length > 0 && completed === items.length ? 'archive' : 'current'
      byTab[tab].push({ goal, tasks: items, completed })
    }
    return byTab
  }, [goals, tasks])

  useLayoutEffect(() => {
    if (busy) return
    const trigger = statusTrigger.current
    statusTrigger.current = null
    // Completing or reopening the last task can move its goal out of the visible tab.
    if (trigger && !trigger.isConnected && document.activeElement === document.body) {
      tabList.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    }
  }, [busy, tasks])

  async function addGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (title.trim() && await onAddGoal(title)) setTitle('')
  }

  async function removeGoal(goal: Goal, card: HTMLDetailsElement | null) {
    const removed = await onRemoveGoal(goal, card)
    if (removed) requestAnimationFrame(() => tabList.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
    return removed
  }

  function toggleTask(task: Task, trigger: HTMLButtonElement) {
    if (document.activeElement === trigger) statusTrigger.current = trigger
    void onToggleTask(task)
  }

  return (
    <section className="panel goals-panel" aria-labelledby="goals-heading">
      <header className="panel-header"><h2 id="goals-heading">Цели</h2></header>
      <Tabs.Root defaultValue="current">
        <Tabs.List className="goal-tabs" aria-label="Статус целей" ref={tabList}>
          {tabs.map((tab) => <Tabs.Trigger key={tab.id} value={tab.id}>{tab.label}</Tabs.Trigger>)}
        </Tabs.List>
        {tabs.map((tab) => (
          <Tabs.Content className="goal-tab-content" key={tab.id} value={tab.id}>
            {loadState === 'loading' && <p className="goal-empty" role="status">Загрузка целей…</p>}
            {loadState === 'error' && (
              <div className="goal-empty">
                <p role="alert">Не удалось загрузить цели.</p>
                <Button variant="outline" size="sm" onClick={onRetry}>Повторить</Button>
              </div>
            )}
            {loadState === 'ready' && (
              <>
                {tab.id === 'current' && (
                  <form className="goal-create" onSubmit={(event) => void addGoal(event)}>
                    <Input aria-label="Название цели" placeholder="Новая цель…" value={title} maxLength={goalTitleLimit}
                      readOnly={busy} onChange={(event) => setTitle(event.target.value)} required />
                    <Button type="submit" size="icon" aria-label="Добавить цель" title="Добавить цель" disabled={busy || !title.trim()}>
                      <Plus strokeWidth={1.5} aria-hidden="true" />
                    </Button>
                  </form>
                )}
                {grouped[tab.id].length === 0 ? <p className="goal-empty">{tab.empty}</p> : (
                  <div className="goal-list">
                    {grouped[tab.id].map((card) => <GoalCard key={card.goal.id} {...card}
                      blockers={blockers} selectedDate={selectedDate} busy={busy} onAddTask={onAddTask}
                      onOpenTask={onOpenTask} onToggleTask={toggleTask} onRemoveGoal={removeGoal} onSetColor={onSetColor} />)}
                  </div>
                )}
              </>
            )}
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </section>
  )
}
