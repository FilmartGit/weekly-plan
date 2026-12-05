import type { Statistics } from './statistics'

export const taskTitleLimit = 200
export const taskTextLimit = 10_000
export const taskTagLimit = 40

export const taskChannels = {
  list: 'tasks:list',
  statistics: 'tasks:statistics',
  create: 'tasks:create',
  update: 'tasks:update',
  setDone: 'tasks:set-done',
  setPredecessor: 'tasks:set-predecessor',
  remove: 'tasks:remove',
  details: 'tasks:details',
  addTag: 'tasks:add-tag',
  removeTag: 'tasks:remove-tag',
  addEntry: 'tasks:add-entry',
  chooseNoteFiles: 'tasks:choose-note-files',
  addNote: 'tasks:add-note',
  setSubtaskDone: 'tasks:set-subtask-done',
  removeSubtask: 'tasks:remove-subtask',
  removeTime: 'tasks:remove-time',
  attachFile: 'tasks:attach-file',
  openAttachment: 'tasks:open-attachment',
  removeAttachment: 'tasks:remove-attachment',
} as const

export type Task = {
  id: number
  title: string
  date: string
  createdAt: string
  done: boolean
  goalId: number | null
  predecessorId: number | null
}

export type NewTask = Pick<Task, 'title' | 'date'> & { goalId?: number | null }
export type TaskUpdate = Pick<Task, 'id' | 'title' | 'date' | 'done'> & {
  description: string
  goalId?: number | null
}

export type EntryKind = 'note' | 'subtask' | 'time'
export type TaskEntry = {
  id: number
  kind: EntryKind
  text: string
  minutes: number | null
  done: boolean
  createdAt: string
}

export type NewEntry =
  | { taskId: number; kind: 'subtask'; text: string }
  | { taskId: number; kind: 'time'; text: string; minutes: number }

export type TaskAttachment = {
  id: number
  name: string
  entryId: number | null
}

export type NoteFiles = { token: string; names: string[] }
export type NewNote = { taskId: number; text: string; fileToken: string | null }
export type SavedNote = { entry: TaskEntry; attachments: TaskAttachment[] }

export type TaskDetails = {
  description: string
  entries: TaskEntry[]
  attachments: TaskAttachment[]
  tags: TaskTag[]
  availableTags: TaskTag[]
}

export type TaskTag = { id: number; name: string }
export type TaskTags = Pick<TaskDetails, 'tags' | 'availableTags'>

export type TaskApi = {
  list(): Promise<Task[]>
  statistics(): Promise<Statistics>
  create(input: NewTask): Promise<Task>
  update(input: TaskUpdate): Promise<Task>
  setDone(taskId: number, done: boolean): Promise<Task>
  setPredecessor(taskId: number, predecessorId: number | null): Promise<Task>
  remove(taskId: number): Promise<void>
  details(taskId: number): Promise<TaskDetails>
  addTag(taskId: number, name: string): Promise<TaskTags>
  removeTag(taskId: number, tagId: number): Promise<TaskTags>
  addEntry(input: NewEntry): Promise<TaskEntry>
  chooseNoteFiles(taskId: number): Promise<NoteFiles | null>
  addNote(input: NewNote): Promise<SavedNote>
  setSubtaskDone(taskId: number, entryId: number, done: boolean): Promise<TaskEntry>
  removeSubtask(taskId: number, entryId: number): Promise<void>
  removeTime(taskId: number, entryId: number): Promise<void>
  attachFile(taskId: number): Promise<TaskAttachment | null>
  openAttachment(taskId: number, attachmentId: number): Promise<void>
  removeAttachment(taskId: number, attachmentId: number): Promise<void>
}

export function isTaskDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false

  const day = new Date(value + 'T00:00:00Z')
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
}
