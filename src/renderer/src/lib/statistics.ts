import type { Statistics } from '../../../shared/statistics'
import { addDays, dateFromKey, dateKey, startOfWeek } from './calendar'
import { taskChains } from './task-chain'

export type Period = 'week' | 'month' | 'year' | 'range'
export type Range = { from: string; to: string }
export type ReportFilters = { goal: string; tag: string; chain: string }

export function reportRange(period: Period, date: string, custom: Range): Range {
  if (period === 'range') return custom
  const anchor = dateFromKey(date)
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  if (period === 'year') return { from: year + '-01-01', to: year + '-12-31' }
  if (period === 'month') return {
    from: dateKey(new Date(year, month, 1)),
    to: dateKey(new Date(year, month + 1, 0)),
  }
  const start = startOfWeek(anchor)
  return { from: dateKey(start), to: dateKey(addDays(start, 6)) }
}

function localDay(timestamp: string): string {
  return dateKey(new Date(timestamp))
}

export function taskReport(data: Statistics, range: Range, filters: ReportFilters) {
  const { sequences } = taskChains(data.tasks)
  const byId = new Map(data.tasks.map((task) => [task.id, task]))
  const chainList = [...new Set(sequences.values())].filter((steps) => steps.length > 1)
  const tagIds = new Map<number, number[]>()
  for (const { taskId, tagId } of data.links) {
    const ids = tagIds.get(taskId)
    if (ids) ids.push(tagId)
    else tagIds.set(taskId, [tagId])
  }
  const inPeriod = (day: string) => Boolean(range.from && range.to && day >= range.from && day <= range.to)
  const scoped = data.tasks.filter((task) =>
    (!filters.goal || (task.goalId?.toString() ?? 'none') === filters.goal) &&
    (!filters.chain || ((sequences.get(task.id)?.length ?? 0) > 1
      ? String(sequences.get(task.id)![0].id) : 'none') === filters.chain) &&
    (!filters.tag || (filters.tag === 'none'
      ? !tagIds.has(task.id) : tagIds.get(task.id)?.includes(Number(filters.tag)))))
  const scopedIds = new Set(scoped.map(({ id }) => id))
  const completed = scoped.filter((task) => task.done && task.completedAt && inPeriod(localDay(task.completedAt)))
    .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!))
  const reschedules = data.reschedules.filter((move) => scopedIds.has(move.taskId) && inPeriod(localDay(move.changedAt)))
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt))
  const chains = chainList.filter((steps) => steps.some((step) => {
    const task = byId.get(step.id)!
    return scopedIds.has(step.id) && (inPeriod(step.date) || Boolean(task.completedAt && inPeriod(localDay(task.completedAt))))
  })).map((steps) => {
    const done = steps.filter((step) => step.done).length
    const lastCompletion = steps.map((step) => byId.get(step.id)?.completedAt ?? '').sort().at(-1)
    return { steps, done, completedInPeriod: done === steps.length && Boolean(lastCompletion &&
      steps.every((step) => byId.get(step.id)?.completedAt) && inPeriod(localDay(lastCompletion))) }
  })
  const groups = new Map<string, number>()
  const goals = new Map<number | null, number>()
  for (const task of completed) {
    const keys = tagIds.get(task.id)?.map(String) ?? ['none']
    for (const key of keys) groups.set(key, (groups.get(key) ?? 0) + 1)
    goals.set(task.goalId, (goals.get(task.goalId) ?? 0) + 1)
  }

  return {
    completed, reschedules, chains, chainList, groups, goals, tagIds, byId,
    onTime: completed.filter((task) => task.completionDue && localDay(task.completedAt!) <= task.completionDue).length,
    movedTasks: new Set(reschedules.map((move) => move.taskId)).size,
    undated: scoped.filter((task) => task.done && !task.completedAt).length,
  }
}
