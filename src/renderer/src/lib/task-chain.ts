import type { Task } from '../../../shared/tasks'

export function taskChains(tasks: Task[]) {
  const successors = new Map(tasks.flatMap((task) =>
    task.predecessorId === null ? [] : [[task.predecessorId, task] as const]))
  const blockers = new Map<number, Task>()
  const sequences = new Map<number, Task[]>()

  for (const root of tasks) {
    if (root.predecessorId !== null) continue
    const sequence: Task[] = []
    let blocker: Task | undefined
    for (let step: Task | undefined = root; step; step = successors.get(step.id)) {
      if (blocker) blockers.set(step.id, blocker)
      if (!step.done) blocker ??= step
      sequence.push(step)
      sequences.set(step.id, sequence)
    }
  }

  return { blockers, sequences, successors }
}
