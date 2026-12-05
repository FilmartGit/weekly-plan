import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isTaskDate } from '../../../shared/tasks'
import type { Statistics } from '../../../shared/statistics'
import { Button } from '@/components/ui/button'
import { dateFromKey, dateKey } from '@/lib/calendar'
import { reportRange, taskReport, type Period, type Range, type ReportFilters } from '@/lib/statistics'
import { StatisticsChart } from './statistics-chart'
import { CompletedTasksList, RescheduleHistory } from './statistics-lists'

const periods = [
  { id: 'week', label: 'Неделя' },
  { id: 'month', label: 'Месяц' },
  { id: 'year', label: 'Год' },
  { id: 'range', label: 'Свой период' },
] as const
const reportDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' })

export function StatisticsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [today] = useState(() => dateKey(new Date()))
  const [period, setPeriod] = useState<Period>('month')
  const [yearInput, setYearInput] = useState(today.slice(0, 4))
  const [anchor, setAnchor] = useState(today)
  const [custom, setCustom] = useState<Range>({ from: today.slice(0, 7) + '-01', to: today })
  const [filters, setFilters] = useState<ReportFilters>({ goal: '', tag: '', chain: '' })
  const [segment, setSegment] = useState('')
  const [data, setData] = useState<Statistics>()
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    let active = true
    void window.tasks.statistics().then((snapshot) => {
      if (active) setData(snapshot)
    }).catch(() => {
      if (active) setLoadFailed(true)
    })
    return () => { active = false }
  }, [attempt])

  const { from, to } = reportRange(period, anchor, custom)
  const validRange = isTaskDate(from) && isTaskDate(to) && from <= to
    && (period !== 'year' || /^[1-9]\d{3}$/.test(yearInput))
  const report = useMemo(() => data && taskReport(data, { from, to }, filters), [data, from, to, filters])
  const tagNames = new Map(data?.tags.map((tag) => [String(tag.id), tag.name]))
  tagNames.set('none', 'Без тегов')
  const goalNames = new Map(data?.goals.map((goal) => [goal.id, goal.title]))
  const slices = [...(report?.groups ?? [])].map(([id, count]) => ({ id, name: tagNames.get(id) ?? '', count }))
  const visible = !segment ? report?.completed ?? [] : report?.completed.filter((task) => segment === 'none'
    ? !report.tagIds.has(task.id) : report.tagIds.get(task.id)?.includes(Number(segment))) ?? []

  function changeFilter(key: keyof ReportFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }))
    setSegment('')
  }

  return (
    <dialog className="task-dialog statistics-dialog" ref={dialog} closedby="any"
      aria-labelledby="statistics-heading" onClose={onClose}>
      <header className="task-dialog-header statistics-header">
        <h2 id="statistics-heading">Статистика задач</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Закрыть статистику" onClick={() => dialog.current?.close()} autoFocus>
          <X aria-hidden="true" />
        </Button>
      </header>
      <div className="task-dialog-content statistics-content">
        {!data || !report ? (
          loadFailed ? <div className="statistics-empty">
            <p role="alert">Не удалось загрузить статистику.</p>
            <Button variant="outline" onClick={() => { setLoadFailed(false); setAttempt(attempt + 1) }}>Повторить</Button>
          </div> : <p role="status">Загрузка статистики…</p>
        ) : <>
          <div className="statistics-periods" role="group" aria-label="Период отчёта">
            {periods.map(({ id, label }) => <button key={id} type="button" aria-pressed={period === id}
              onClick={() => { setPeriod(id); setYearInput(anchor.slice(0, 4)); setSegment('') }}>{label}</button>)}
          </div>

          <div className="statistics-filters">
            {period === 'range' ? <>
              <label>С даты<input type="date" value={custom.from}
                onChange={(event) => { setCustom({ ...custom, from: event.target.value }); setSegment('') }} /></label>
              <label>По дату<input type="date" value={custom.to}
                onChange={(event) => { setCustom({ ...custom, to: event.target.value }); setSegment('') }} /></label>
            </> : <label>{period === 'week' ? 'Дата в неделе' : period === 'month' ? 'Месяц' : 'Год'}
              <input type={period === 'week' ? 'date' : period === 'month' ? 'month' : 'number'}
                min={period === 'year' ? 1000 : undefined} max={period === 'year' ? 9999 : undefined}
                value={period === 'year' ? yearInput : period === 'month' ? anchor.slice(0, 7) : anchor}
                onChange={(event) => {
                  const value = event.target.value
                  if (period === 'year') setYearInput(value)
                  const next = period === 'year' ? value + '-01-01' : period === 'month' ? value + '-01' : value
                  if (isTaskDate(next)) { setAnchor(next); setSegment('') }
                }} />
            </label>}
            <label>Цель<select value={filters.goal} onChange={(event) => changeFilter('goal', event.target.value)}>
              <option value="">Все цели</option><option value="none">Без цели</option>
              {data.goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
            </select></label>
            <label>Тег<select value={filters.tag} onChange={(event) => changeFilter('tag', event.target.value)}>
              <option value="">Все теги</option><option value="none">Без тегов</option>
              {data.tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </select></label>
            <label>Цепочка<select value={filters.chain} onChange={(event) => changeFilter('chain', event.target.value)}>
              <option value="">Все задачи</option><option value="none">Без цепочки</option>
              {report.chainList.map(([root]) => <option key={root.id} value={root.id}>{root.title}</option>)}
            </select></label>
          </div>
          {!validRange ? <p className="statistics-empty" role="alert">Укажите корректный год или диапазон дат.</p> : <>
            <p className="statistics-date">{reportDate.format(dateFromKey(from))} — {reportDate.format(dateFromKey(to))}</p>
            <dl className="statistics-metrics">
              <div><dt>Завершено</dt><dd>{report.completed.length}</dd></div>
              <div><dt>В срок или раньше</dt><dd>{report.onTime}<small> / {report.completed.length}</small></dd></div>
              <div><dt>Переносы</dt><dd>{report.reschedules.length}</dd></div>
              <div><dt>Задачи с переносами</dt><dd>{report.movedTasks}</dd></div>
              <div><dt>Завершённые цепочки</dt><dd>{report.chains.filter((chain) => chain.completedInPeriod).length}</dd></div>
            </dl>
            <StatisticsChart slices={slices} selected={segment}
              onSelect={(id) => setSegment((current) => current === id ? '' : id)} />
            <section className="statistics-block">
              <div className="statistics-block-heading">
                <h3>Завершённые задачи</h3>
                {segment && <Button type="button" size="sm" variant="outline" onClick={() => setSegment('')}>{tagNames.get(segment)} <X aria-label="Сбросить фильтр диаграммы" /></Button>}
              </div>
              {visible.length ? <CompletedTasksList tasks={visible} goalNames={goalNames} />
                : <p className="statistics-empty">Нет завершённых задач.</p>}
              {report.undated > 0 && <p className="statistics-note">Вне отчёта: {report.undated} завершённых задач без сохранённой даты завершения.</p>}
            </section>
            <div className="statistics-breakdown">
              <section className="statistics-block">
                <h3>Вклад целей</h3>
                {report.goals.size ? <ul className="statistics-rows">
                  {[...report.goals].sort((a, b) => b[1] - a[1]).map(([id, count]) => <li key={id ?? 'none'}>
                    <span>{goalNames.get(id ?? -1) ?? 'Без цели'}</span><strong>{count}</strong>
                  </li>)}
                </ul> : <p className="statistics-empty">Нет данных за период.</p>}
              </section>
              <section className="statistics-block">
                <h3>Прогресс цепочек</h3>
                {report.chains.length ? <ul className="statistics-rows statistics-chain-progress">
                  {report.chains.map(({ steps, done }) => <li key={steps[0].id}>
                    <strong>{steps[0].title}</strong>
                    <progress className="goal-progress" value={done} max={steps.length}
                      aria-label={'Прогресс цепочки: ' + steps[0].title} aria-valuetext={done + ' из ' + steps.length} />
                    <div className="statistics-chain-counts">
                      <span>Завершено <strong>{done} из {steps.length}</strong></span>
                      <span>Осталось <strong>{steps.length - done}</strong></span>
                    </div>
                  </li>)}
                </ul> : <p className="statistics-empty">Нет цепочек за период.</p>}
              </section>
            </div>
            <section className="statistics-block">
              <h3>История переносов</h3>
              {report.reschedules.length ? <RescheduleHistory reschedules={report.reschedules} byId={report.byId} />
                : <p className="statistics-empty">Нет записанных переносов.</p>}
            </section>
          </>}
        </>}
      </div>
    </dialog>
  )
}
