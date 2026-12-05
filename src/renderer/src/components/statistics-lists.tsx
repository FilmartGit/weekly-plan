import { type CSSProperties, type KeyboardEvent, useMemo, useState } from 'react'
import type { StatisticsTask, TaskReschedule } from '../../../shared/statistics'
import { dateFromKey } from '@/lib/calendar'

const visibleRows = 10
const rowHeight = 44
const headingHeight = 30
const overscan = 5 * rowHeight
const reportDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' })
const moveDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' })

function useReportWindow(height: number, viewport: number) {
  const [scrollTop, setScrollTop] = useState(0)
  const top = Math.min(scrollTop, Math.max(0, height - viewport))
  return {
    setScrollTop,
    start: Math.max(0, top - overscan),
    end: Math.min(height, top + viewport + overscan),
  }
}

function Spacer({ height }: { height: number }) {
  return height > 0 ? <li className="statistics-list-spacer" aria-hidden="true" style={{ height }} /> : null
}

function scrollToBoundary(event: KeyboardEvent<HTMLUListElement>) {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (event.key !== 'Home' && event.key !== 'End') return
  const list = event.currentTarget
  if (list.scrollHeight <= list.clientHeight) return
  event.preventDefault()
  list.scrollTop = event.key === 'Home' ? 0 : list.scrollHeight - list.clientHeight
}

export function CompletedTasksList({ tasks, goalNames }: {
  tasks: StatisticsTask[]
  goalNames: ReadonlyMap<number, string>
}) {
  const { setScrollTop, start, end } = useReportWindow(tasks.length * rowHeight, visibleRows * rowHeight)
  const first = Math.floor(start / rowHeight)
  const last = Math.ceil(end / rowHeight)

  return (
    <ul className="statistics-rows statistics-completed-scroll" aria-label="Завершённые задачи"
      tabIndex={tasks.length > visibleRows ? 0 : undefined}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      onKeyDown={scrollToBoundary}
      style={{ '--visible-rows': visibleRows, '--report-row': rowHeight + 'px' } as CSSProperties}>
      <Spacer height={first * rowHeight} />
      {tasks.slice(first, last).map((task, index) => (
        <li key={task.id} aria-posinset={first + index + 1} aria-setsize={tasks.length}>
          <span className="statistics-row-title" title={task.title}>
            {task.title}<small>{goalNames.get(task.goalId ?? -1) ?? 'Без цели'}</small>
          </span>
          <time dateTime={task.completedAt!}>{reportDate.format(new Date(task.completedAt!))}</time>
        </li>
      ))}
      <Spacer height={(tasks.length - last) * rowHeight} />
    </ul>
  )
}

function groupMoves(reschedules: TaskReschedule[]) {
  const byTask = new Map<number, TaskReschedule[]>()
  for (const move of reschedules) {
    const group = byTask.get(move.taskId)
    if (group) group.push(move)
    else byTask.set(move.taskId, [move])
  }

  let height = 0
  let remainingRows = visibleRows
  let visibleHeadings = 0
  const groups = Array.from(byTask, ([taskId, moves], index) => {
    const top = height
    height += headingHeight + moves.length * rowHeight
    if (remainingRows > 0) {
      visibleHeadings++
      remainingRows -= moves.length
    }
    return { taskId, moves: moves.reverse(), index, top, bottom: height }
  })
  return { groups, height, visibleHeadings }
}

export function RescheduleHistory({ reschedules, byId }: {
  reschedules: TaskReschedule[]
  byId: ReadonlyMap<number, StatisticsTask>
}) {
  const { groups, height, visibleHeadings } = useMemo(() => groupMoves(reschedules), [reschedules])
  const viewport = visibleRows * rowHeight + visibleHeadings * headingHeight
  const { setScrollTop, start, end } = useReportWindow(height, viewport)
  const shown = groups.filter((group) => group.bottom > start && group.top < end)

  return (
    <ul className="statistics-move-scroll" aria-label="История переносов по задачам"
      tabIndex={reschedules.length > visibleRows ? 0 : undefined}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      onKeyDown={scrollToBoundary}
      style={{
        '--visible-rows': visibleRows, '--visible-headings': visibleHeadings,
        '--report-row': rowHeight + 'px', '--report-heading': headingHeight + 'px',
      } as CSSProperties}>
      <Spacer height={shown[0]?.top ?? 0} />
      {shown.map(({ taskId, moves, index, top }) => {
        const rowsTop = top + headingHeight
        const first = Math.max(0, Math.floor((start - rowsTop) / rowHeight))
        const last = Math.min(moves.length, Math.max(first, Math.ceil((end - rowsTop) / rowHeight)))
        const title = byId.get(taskId)?.title
        return (
          <li key={taskId} className="statistics-move-group" aria-posinset={index + 1} aria-setsize={groups.length}>
            <h4 title={title}>{title}</h4>
            <ol className="statistics-rows statistics-move-timeline">
              <Spacer height={first * rowHeight} />
              {moves.slice(first, last).map((move, offset) => (
                <li key={first + offset} aria-posinset={first + offset + 1} aria-setsize={moves.length}>
                  <span>{reportDate.format(dateFromKey(move.fromDate))} → {reportDate.format(dateFromKey(move.toDate))}</span>
                  <time dateTime={move.changedAt}>{moveDate.format(new Date(move.changedAt))}</time>
                </li>
              ))}
              <Spacer height={(moves.length - last) * rowHeight} />
            </ol>
          </li>
        )
      })}
      <Spacer height={height - (shown.at(-1)?.bottom ?? 0)} />
    </ul>
  )
}
