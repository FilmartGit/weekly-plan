import type { Goal } from './goals'
import type { Task, TaskTag } from './tasks'

export type StatisticsTask = Task & { completedAt: string | null; completionDue: string | null }
export type TaskReschedule = { taskId: number; fromDate: string; toDate: string; changedAt: string }
export type Statistics = {
  tasks: StatisticsTask[]
  goals: Goal[]
  tags: TaskTag[]
  links: { taskId: number; tagId: number }[]
  reschedules: TaskReschedule[]
}
