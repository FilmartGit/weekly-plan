import { ChartColumn, Settings } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Confetti } from '@/components/confetti'
import { GoalsPanel } from '@/components/goals-panel'
import { QuickAddDialog, QuickAddForm } from '@/components/quick-add'
import { StatisticsDialog } from '@/components/statistics-dialog'
import { SettingsDialog } from '@/components/settings-dialog'
import { TaskDialog } from '@/components/task-dialog'
import { TaskStatusButton } from '@/components/task-status-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { animateEntrance, animateRemoval } from '@/lib/motion'
import { applyAppearance } from '@/lib/appearance'
import { taskChains } from '@/lib/task-chain'
import {
  addDays, dateFromKey, dateKey, formatMonth, formatWeek, fullDate, longDate, monthDays,
  shiftMonth, startOfWeek, weekdays,
} from '@/lib/calendar'
import type { Appearance, AppearanceChange } from '../../shared/appearance'
import type { Goal, SelectableGoalColor } from '../../shared/goals'
import type { NewTask, Task } from '../../shared/tasks'

const firstCalendarYear = 1990
const lastCalendarYear = 3300
const monthsOfYear = Array.from({ length: 12 }, (_, month) => month)

export function App({ initialAppearance }: { initialAppearance: Appearance }) {
  const [appearance, setAppearance] = useState(initialAppearance)
  const [celebration, setCelebration] = useState(0)
  const clearCelebration = useCallback(() => setCelebration(0), [])
  const [appearanceError, setAppearanceError] = useState('')
  const appearanceRequest = useRef(0)
  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()))
  const [tasks, setTasks] = useState<Task[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [selectedDate, setSelectedDate] = useState(() => dateFromKey(todayKey))
  const [visibleMonth, setVisibleMonth] = useState(() => shiftMonth(selectedDate, 0))
  const [showMonths, setShowMonths] = useState(false)
  const calendarGrid = useRef<HTMLDivElement>(null)
  const yearPicker = useRef<HTMLDialogElement>(null)
  const monthTrigger = useRef<HTMLButtonElement>(null)
  const [taskId, setTaskId] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const writing = useRef(false)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [showStatistics, setShowStatistics] = useState(false)
  const statisticsTrigger = useRef<HTMLButtonElement>(null)
  const settings = useRef<HTMLDialogElement>(null)
  const taskTrigger = useRef<HTMLButtonElement>(null)
  const selectedDayButton = useRef<HTMLButtonElement>(null)
  const weekAgenda = useRef<HTMLDivElement>(null)
  const selectedGroup = useRef<HTMLElement>(null)
  const task = tasks.find((item) => item.id === taskId)
  const { blockers, sequences, successors } = useMemo(() => taskChains(tasks), [tasks])
  const sequence = task ? sequences.get(task.id) : undefined
  const predecessorOptions = useMemo(() => task ? tasks.filter((candidate) =>
    candidate.id === task.predecessorId ||
    (!sequence?.includes(candidate) && !successors.has(candidate.id))) : [],
  [task, tasks, sequence, successors])
  const goalsById = useMemo(() => new Map(goals.map((goal) => [goal.id, goal])), [goals])
  const taskGoal = task?.goalId == null ? undefined : goalsById.get(task.goalId)
  const weekStart = startOfWeek(selectedDate)
  const calendarYear = visibleMonth.getFullYear()
  const calendarMonth = visibleMonth.getMonth()
  const selectedKey = dateKey(selectedDate)
  const tasksByDate = useMemo(() => {
    const byDate = new Map<string, Task[]>()
    for (const item of tasks) {
      const items = byDate.get(item.date)
      if (items) items.push(item)
      else byDate.set(item.date, [item])
    }
    return byDate
  }, [tasks])

  const weekDays = weekdays.map((weekday, index) => {
    const date = addDays(weekStart, index)
    const key = dateKey(date)
    return { weekday, date, key, items: tasksByDate.get(key) ?? [] }
  })
  const hasWeekTasks = weekDays.some(({ items }) => items.length > 0)

  async function changeAppearance(change: AppearanceChange) {
    const request = ++appearanceRequest.current
    setAppearanceError('')
    try {
      const saved = await window.appearance.change(change)
      if (!saved.animations || !saved.confetti) setCelebration(0)
      applyAppearance(saved)
      setAppearance(saved)
    } catch {
      if (request === appearanceRequest.current) setAppearanceError('Не удалось сохранить оформление.')
    }
  }

  const openQuickAdd = useCallback(() => {
    if (loadState !== 'ready' || writing.current || showQuickAdd || document.querySelector('dialog[open]')) return false
    setError('')
    setShowQuickAdd(true)
    return true
  }, [loadState, showQuickAdd])

  useEffect(() => {
    function handleQuickAdd(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
        !event.ctrlKey || event.altKey || event.metaKey) return

      const quickAdd = !event.shiftKey && (event.code === 'Space' || event.key === ' ')
      const alternate = event.shiftKey && (event.code === 'KeyN' || event.key.toLowerCase() === 'n')
      if (!quickAdd && !alternate) return

      if (openQuickAdd()) event.preventDefault()
    }

    window.addEventListener('keydown', handleQuickAdd)
    return () => window.removeEventListener('keydown', handleQuickAdd)
  }, [openQuickAdd])

  useEffect(() => {
    const refreshToday = () => setTodayKey(dateKey(new Date()))
    window.addEventListener('focus', refreshToday)
    return () => window.removeEventListener('focus', refreshToday)
  }, [])

  useEffect(() => {
    const agenda = weekAgenda.current
    const group = selectedGroup.current
    if (!agenda || !group || agenda.scrollHeight <= agenda.clientHeight) return

    const track = agenda.getBoundingClientRect()
    const active = group.getBoundingClientRect()
    if (active.top < track.top || active.bottom > track.bottom) {
      agenda.scrollTop += active.top - track.top
    }
  }, [selectedKey, hasWeekTasks])

  useEffect(() => {
    let cancelled = false
    async function loadTasks() {
      try {
        const [storedTasks, storedGoals] = await Promise.all([window.tasks.list(), window.goals.list()])
        if (cancelled) return
        setTasks(storedTasks)
        setGoals(storedGoals)
        setLoadState('ready')
      } catch {
        if (!cancelled) setLoadState('error')
      }
    }
    void loadTasks()
    return () => { cancelled = true }
  }, [loadAttempt])

  useEffect(() => {
    const animation = animateEntrance(calendarGrid.current)
    return () => animation?.cancel()
  }, [calendarYear, calendarMonth, showMonths])

  function selectDate(date: Date) {
    setSelectedDate(date)
    setVisibleMonth(shiftMonth(date, 0))
    setShowMonths(false)
    setTaskId(null)
  }

  function selectToday() {
    const now = new Date()
    setTodayKey(dateKey(now))
    selectDate(now)
  }

  function chooseYear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const year = Number(new FormData(event.currentTarget).get('year'))
    if (!Number.isInteger(year) || year < firstCalendarYear || year > lastCalendarYear) return
    setVisibleMonth(new Date(year, calendarMonth, 1))
    setShowMonths(true)
    yearPicker.current?.close()
  }

  function openTask(item: Task, trigger: HTMLButtonElement) {
    taskTrigger.current = trigger
    setSelectedDate(dateFromKey(item.date))
    setTaskId(item.id)
  }

  function closeDetails() {
    setTaskId(null)
    const trigger = taskTrigger.current
    if (trigger?.isConnected) {
      trigger.focus()
    } else {
      selectedDayButton.current?.focus()
    }
  }

  function retryLoad() {
    setLoadState('loading')
    setLoadAttempt((attempt) => attempt + 1)
  }

  async function write(action: () => Promise<void>, errorMessage: string): Promise<boolean> {
    if (writing.current || loadState !== 'ready') return false

    writing.current = true
    setSaving(true)
    setError('')
    setAnnouncement('')
    try {
      await action()
      return true
    } catch {
      setError(errorMessage)
      return false
    } finally {
      writing.current = false
      setSaving(false)
    }
  }

  function createTask(input: NewTask) {
    return write(async () => {
      const saved = await window.tasks.create(input)
      setTasks((items) => [...items, saved])
      setAnnouncement('Добавлено: ' + saved.title)
    }, 'Не удалось сохранить задачу. Попробуйте ещё раз.')
  }

  function addGoal(title: string) {
    return write(async () => {
      const goal = await window.goals.create(title)
      setGoals((items) => [...items, goal])
      setAnnouncement('Добавлена цель: ' + goal.title)
    }, 'Не удалось создать цель. Попробуйте ещё раз.')
  }

  function removeGoal(goal: Goal, card: HTMLElement | null) {
    return write(async () => {
      await window.goals.remove(goal.id)
      await animateRemoval(card)
      setGoals((items) => items.filter((item) => item.id !== goal.id))
      setTasks((items) => items.map((item) => item.goalId === goal.id ? { ...item, goalId: null } : item))
      setAnnouncement('Удалена цель: ' + goal.title + '. Задачи остались в плане.')
    }, 'Не удалось удалить цель. Попробуйте ещё раз.')
  }

  function setGoalColor(id: number, color: SelectableGoalColor) {
    return write(async () => {
      const saved = await window.goals.setColor(id, color)
      setGoals((items) => items.map((goal) => goal.id === saved.id ? saved : goal))
      setAnnouncement('Цвет цели обновлён: ' + saved.title)
    }, 'Не удалось сохранить цвет цели.')
  }

  function updateTask(saved: Task) {
    if (appearance.animations && appearance.confetti && saved.done && tasks.some((item) => item.id === saved.id && !item.done)) {
      setCelebration((current) => current + 1)
    }
    setTasks((items) => items.map((item) => item.id === saved.id ? saved : item))
  }

  function toggleTask(task: Task) {
    return write(async () => {
      const saved = await window.tasks.setDone(task.id, !task.done)
      updateTask(saved)
      setAnnouncement(saved.done ? 'Задача выполнена: ' + saved.title : 'Возвращена в работу: ' + saved.title)
    }, 'Не удалось изменить статус задачи. Попробуйте ещё раз.')
  }

  function removeTask(removed: Task) {
    setTasks((items) => items.filter((item) => item.id !== removed.id)
      .map((item) => item.predecessorId === removed.id ? { ...item, predecessorId: null } : item))
    setTaskId(null)
    setAnnouncement('Удалена задача: ' + removed.title)
    requestAnimationFrame(() => selectedDayButton.current?.focus())
  }

  const confetti = appearance.animations && appearance.confetti && celebration > 0
    ? <Confetti key={celebration} onFinish={clearCelebration} /> : null

  return (
    <>
      {error && !showQuickAdd && <p className="save-error" role="alert">{error}</p>}
      <p className="sr-only" aria-live="polite">{announcement}</p>
      <main className="planner" aria-label="Недельный план">
        <section className="panel week-panel" aria-labelledby="week-heading">
          <header className="panel-header">
            <h2 id="week-heading">Неделя</h2>
            <p>{formatWeek(weekStart)}</p>
          </header>
          <div className="week-days" role="group" aria-label="Дни недели">
            {weekDays.map(({ weekday, date, key }) => (
              <Button
                key={key}
                className="week-day"
                variant="ghost"
                aria-label={fullDate.format(date)}
                aria-pressed={key === selectedKey}
                ref={key === selectedKey ? selectedDayButton : null}
                aria-current={key === todayKey ? 'date' : undefined}
                onClick={() => selectDate(date)}
              >
                <span>{weekday}</span>
                <strong>{date.getDate()}</strong>
              </Button>
            ))}
          </div>

          <div className="week-agenda" ref={weekAgenda}>
            {loadState === 'loading' && <p className="empty-day" role="status">Загрузка задач…</p>}
            {loadState === 'error' && (
              <div className="empty-day">
                <p role="alert">Не удалось загрузить задачи.</p>
                <Button variant="outline" size="sm" className="mt-2" onClick={retryLoad}>Повторить</Button>
              </div>
            )}
            {loadState === 'ready' && !hasWeekTasks && (
              <p className="empty-day">На эту неделю задач нет.</p>
            )}
            {hasWeekTasks && weekDays.map(({ weekday, date, key, items }) => {
              const selected = key === selectedKey
              if (!selected && items.length === 0) return null

              return (
                <section key={key} className="week-group" data-selected={selected || undefined} ref={selected ? selectedGroup : null}>
                  <h3>
                    {weekday}, {longDate.format(date)}
                    {selected && <span className="sr-only"> — выбранный день</span>}
                  </h3>
                  {items.length === 0 ? <p className="empty-day">На этот день задач нет.</p> : (
                    <ul className="task-list">
                      {items.map((item) => {
                        const goal = item.goalId === null ? undefined : goalsById.get(item.goalId)
                        const blocker = blockers.get(item.id)
                        return (
                          <li className="task-list-item" key={item.id}>
                            <TaskStatusButton task={item} busy={saving} blocker={blocker} onToggle={() => void toggleTask(item)} />
                            <button
                              type="button"
                              className="task-row"
                              data-goal-color={goal?.color}
                              aria-pressed={item.id === taskId}
                              onClick={(event) => openTask(item, event.currentTarget)}
                            >
                              {item.done && <span className="sr-only">Выполнено: </span>}
                              <span className="task-title">{item.title}
                                {blocker && !item.done && <small className="task-blocker">После: {blocker.title}</small>}
                              </span>
                              {goal && <span className="sr-only">. Цель: {goal.title}</span>}
                              <span className="task-chevron" aria-hidden="true">›</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>

          <div className="week-quick-add">
            <QuickAddForm date={selectedKey} ready={loadState === 'ready'} saving={saving} onCreate={createTask} />
            <button type="button" className="quick-add-shortcut" aria-haspopup="dialog"
              aria-keyshortcuts="Control+Space Control+Shift+N" disabled={loadState !== 'ready'} onClick={openQuickAdd}>
              Быстрый ввод <kbd>Ctrl+Space</kbd>
            </button>
          </div>
        </section>

        <section className="panel month-panel" aria-labelledby="month-heading">
          <header className="panel-header month-header">
            <h2 id="month-heading" aria-live="polite">
              <button type="button" className="calendar-heading-button" ref={monthTrigger} aria-label={formatMonth(visibleMonth) + ': выбор месяца'}
                aria-expanded={showMonths} onClick={() => setShowMonths((open) => !open)}>
                {formatMonth(visibleMonth)}
              </button>{' '}
              <button type="button" className="calendar-heading-button" aria-label={calendarYear + ': выбор года'}
                aria-haspopup="dialog" onClick={() => {
                  yearPicker.current?.querySelector('form')?.reset()
                  yearPicker.current?.showModal()
                  yearPicker.current?.querySelector('input')?.select()
                }}>
                {calendarYear}
              </button>
            </h2>
            <div className="month-nav" role="group" aria-label="Навигация по календарю">
              <Button variant="outline" size="sm" onClick={selectToday}>Сегодня</Button>
              <div className="month-arrows">
                <Button variant="ghost" size="icon-sm" aria-label={showMonths ? 'Предыдущий год' : 'Предыдущий месяц'}
                  disabled={calendarYear <= firstCalendarYear && (showMonths || calendarMonth === 0)}
                  onClick={() => setVisibleMonth((date) => shiftMonth(date, showMonths ? -12 : -1))}>‹</Button>
                <Button variant="ghost" size="icon-sm" aria-label={showMonths ? 'Следующий год' : 'Следующий месяц'}
                  disabled={calendarYear >= lastCalendarYear && (showMonths || calendarMonth === 11)}
                  onClick={() => setVisibleMonth((date) => shiftMonth(date, showMonths ? 12 : 1))}>›</Button>
              </div>
            </div>
          </header>

          {showMonths ? (
            <div ref={calendarGrid} className="calendar-months" role="group" aria-label={'Месяцы ' + calendarYear + ' года'}>
              {monthsOfYear.map((month) => {
                const date = new Date(calendarYear, month, 1)
                return (
                  <button key={month} type="button" className="day-card calendar-month"
                    data-selected={month === calendarMonth || undefined} onClick={() => {
                      setVisibleMonth(date)
                      setShowMonths(false)
                      monthTrigger.current?.focus()
                    }}>
                    {formatMonth(date)}
                  </button>
                )
              })}
            </div>
          ) : null}
          {!showMonths && <div className="month-weekdays" aria-hidden="true">
            {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
          </div>}
          {!showMonths && <div ref={calendarGrid} className="month-grid" role="group" aria-label="Дни месяца">
            {monthDays(visibleMonth).map((date) => {
              const key = dateKey(date)
              const items = tasksByDate.get(key) ?? []
              const outsideYearRange = date.getFullYear() < firstCalendarYear || date.getFullYear() > lastCalendarYear
              return (
                <div
                  key={key}
                  className="day-card"
                  data-outside={date.getMonth() !== visibleMonth.getMonth() || undefined}
                  data-selected={key === selectedKey || undefined}
                >
                  <button
                    type="button"
                    className="calendar-day"
                    aria-label={fullDate.format(date) + (items.length ? '. Задач: ' + items.length : '')}
                    aria-current={key === todayKey ? 'date' : undefined}
                    aria-pressed={key === selectedKey}
                    disabled={outsideYearRange}
                    onClick={() => selectDate(date)}
                  >
                    <span>{date.getDate()}</span>
                  </button>
                  {items.length > 0 && (
                    <div className="calendar-tasks">
                      {items.slice(0, 2).map((item) => {
                        const goal = item.goalId === null ? undefined : goalsById.get(item.goalId)
                        const blocker = item.done ? undefined : blockers.get(item.id)
                        const label = item.title + (goal ? '. Цель: ' + goal.title : '') +
                          (blocker ? '. Сначала: ' + blocker.title : '')
                        return (
                          <button
                            type="button"
                            key={item.id}
                            className="calendar-task"
                            data-done={item.done || undefined}
                            data-goal-color={goal?.color}
                            aria-label={label}
                            title={label}
                            onClick={(event) => openTask(item, event.currentTarget)}
                          >
                            <span className="calendar-task-label">{blocker && '🔒 '}{item.title}</span>
                          </button>
                        )
                      })}
                      {items.length > 2 && (
                        <button type="button" className="more-tasks" disabled={outsideYearRange} onClick={() => selectDate(date)}
                          aria-label={'Показать все задачи: ' + fullDate.format(date)}>+{items.length - 2}</button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>}

          <dialog className="settings-dialog calendar-year-dialog" ref={yearPicker} closedby="any" aria-labelledby="calendar-year-title">
            <header className="settings-header"><h2 id="calendar-year-title">Выбор года</h2></header>
            <form className="settings-content" onSubmit={chooseYear}>
              <label className="calendar-year-field">
                Год ({firstCalendarYear}–{lastCalendarYear})
                <Input name="year" type="number" min={firstCalendarYear} max={lastCalendarYear}
                  defaultValue={calendarYear} required autoFocus />
              </label>
              <div className="task-form-actions">
                <Button type="submit">Перейти</Button>
                <Button type="button" variant="outline" onClick={() => yearPicker.current?.close()}>Отмена</Button>
              </div>
            </form>
          </dialog>
        </section>

        <GoalsPanel goals={goals} tasks={tasks} blockers={blockers} selectedDate={selectedKey} loadState={loadState}
          busy={saving} onRetry={retryLoad} onAddGoal={addGoal} onRemoveGoal={removeGoal}
          onAddTask={createTask} onOpenTask={openTask} onToggleTask={toggleTask} onSetColor={setGoalColor} />
      </main>

      <footer className="planner-footer">
        <Button type="button" className="settings-button" variant="ghost" aria-haspopup="dialog"
          aria-controls="settings-dialog" onClick={() => settings.current?.showModal()}>
          <Settings strokeWidth={1.5} aria-hidden="true" /> Персонализация
        </Button>
        <Button type="button" variant="ghost" aria-haspopup="dialog" ref={statisticsTrigger} onClick={() => setShowStatistics(true)}>
          <ChartColumn strokeWidth={1.5} aria-hidden="true" /> Статистика
        </Button>
      </footer>

      {showQuickAdd && <QuickAddDialog date={selectedKey} saving={saving} onCreate={createTask} error={error}
        onClose={() => {
          setError('')
          setShowQuickAdd(false)
        }} />}

      {!task && confetti}
      {task && <TaskDialog key={task.id} task={task} goals={goals} goalTitle={taskGoal?.title ?? null}
        celebration={confetti} sequence={sequence ?? []} predecessorOptions={predecessorOptions} blocker={blockers.get(task.id)}
        onClose={closeDetails} onSaved={updateTask} onRemoved={removeTask} />}

      {showStatistics && <StatisticsDialog onClose={() => {
        setShowStatistics(false)
        statisticsTrigger.current?.focus()
      }} />}

      <SettingsDialog dialogRef={settings} appearance={appearance} error={appearanceError}
        onChange={(change) => void changeAppearance(change)} />
    </>
  )
}
