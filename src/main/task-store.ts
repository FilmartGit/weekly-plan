import { backup, DatabaseSync } from 'node:sqlite'
import { defaultGoalColor, goalTitleLimit, isSelectableGoalColor, type Goal } from '../shared/goals'
import {
  isTaskDate, taskTagLimit, taskTextLimit, taskTitleLimit,
  type NewEntry, type NewTask, type SavedNote, type Task, type TaskAttachment, type TaskDetails, type TaskEntry, type TaskUpdate,
} from '../shared/tasks'
import type { Statistics, TaskReschedule } from '../shared/statistics'
import type { TaskTag, TaskTags } from '../shared/tasks'

const defaultTags = ['Работа', 'Учёба', 'Здоровье', 'Семья', 'Дом', 'Финансы', 'Отдых', 'Личное']

function tagKey(name: string): string {
  return name.normalize('NFKC').toLocaleLowerCase('ru')
}

type StoredTask = Omit<Task, 'done'> & { done: number }
type StoredEntry = Omit<TaskEntry, 'done'> & { done: number }
export type StoredFile = { name: string; storageKey: string }
export const taskStoreVersion = 9

function toTask(row: StoredTask): Task {
  return { ...row, done: row.done === 1 }
}

function toEntry(row: StoredEntry): TaskEntry {
  return { ...row, done: row.done === 1 }
}

function validId(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0
}

function migrate(db: DatabaseSync) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const version = db.prepare('PRAGMA user_version').get()?.user_version
    if (typeof version !== 'number' || version < 0 || version > taskStoreVersion) {
      throw new Error('Неподдерживаемая версия базы задач.')
    }
    if (version === 0) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS tasks (
          id INTEGER PRIMARY KEY,
          title TEXT NOT NULL,
          planned_date TEXT NOT NULL,
          created_at TEXT NOT NULL,
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
        ) STRICT;
        ALTER TABLE tasks ADD COLUMN description TEXT NOT NULL DEFAULT '';

        CREATE TABLE task_entries (
          id INTEGER PRIMARY KEY,
          task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK (kind IN ('note', 'comment', 'subtask', 'time')),
          text TEXT NOT NULL,
          minutes INTEGER,
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
          created_at TEXT NOT NULL,
          CHECK ((kind = 'time' AND minutes IS NOT NULL AND minutes > 0)
            OR (kind <> 'time' AND minutes IS NULL))
        ) STRICT;
        CREATE INDEX task_entries_by_task ON task_entries(task_id);

        CREATE TABLE task_attachments (
          id INTEGER PRIMARY KEY,
          task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          storage_key TEXT NOT NULL UNIQUE
        ) STRICT;
        CREATE INDEX task_attachments_by_task ON task_attachments(task_id);
      `)
    }
    if (version <= 2) {
      // The planned day is canonical; older databases retain the former due_date values unused.
      db.exec(`
        ALTER TABLE task_attachments ADD COLUMN entry_id INTEGER REFERENCES task_entries(id) ON DELETE CASCADE;
        UPDATE task_entries SET kind = 'note' WHERE kind = 'comment';
      `)
    }
    if (version <= 3) {
      db.exec(`
        CREATE TABLE goals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL
        ) STRICT;
        ALTER TABLE tasks ADD COLUMN goal_id INTEGER REFERENCES goals(id) ON DELETE SET NULL;
        CREATE INDEX tasks_by_goal ON tasks(goal_id);
      `)
    }
    if (version <= 4) {
      db.exec(`
        ALTER TABLE goals ADD COLUMN color TEXT NOT NULL DEFAULT 'indigo';
        PRAGMA user_version = 5;
      `)
    }
    if (version < 6) {
      db.exec(`
        ALTER TABLE tasks ADD COLUMN predecessor_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
        CREATE UNIQUE INDEX tasks_by_predecessor ON tasks(predecessor_id);
        PRAGMA user_version = 6;
      `)
    }
    if (version < 7) {
      db.exec(`
        CREATE TABLE task_tags (
          id INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          name_key TEXT NOT NULL UNIQUE
        ) STRICT;
        CREATE TABLE task_tag_links (
          task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          tag_id INTEGER NOT NULL REFERENCES task_tags(id),
          PRIMARY KEY (task_id, tag_id)
        ) STRICT;
        PRAGMA user_version = 7;
      `)
      const seed = db.prepare('INSERT INTO task_tags (name, name_key) VALUES (?, ?)')
      for (const name of defaultTags) seed.run(name, tagKey(name))
    }
    if (version < 8) {
      db.exec(`
        ALTER TABLE tasks ADD COLUMN completed_at TEXT;
        ALTER TABLE tasks ADD COLUMN completion_due TEXT;
        CREATE TABLE task_reschedules (
          id INTEGER PRIMARY KEY,
          task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          from_date TEXT NOT NULL,
          to_date TEXT NOT NULL,
          changed_at TEXT NOT NULL
        ) STRICT;
        CREATE INDEX task_reschedules_by_task ON task_reschedules(task_id);
        PRAGMA user_version = 8;
      `)
    }
    if (version < 9) {
      db.exec(`
        CREATE TABLE attachment_cleanup (
          storage_key TEXT PRIMARY KEY
        ) STRICT;
        CREATE TRIGGER queue_deleted_attachment
        AFTER DELETE ON task_attachments
        BEGIN
          INSERT OR IGNORE INTO attachment_cleanup (storage_key) VALUES (OLD.storage_key);
        END;
        PRAGMA user_version = 9;
      `)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function taskDetails(input: NewTask): NewTask {
  if (typeof input?.title !== 'string' || !isTaskDate(input.date)) {
    throw new Error('Некорректные данные задачи.')
  }

  const title = input.title.trim()
  if (!title || title.length > taskTitleLimit) {
    throw new Error('Некорректное название задачи.')
  }

  return { title, date: input.date }
}

export function openTaskStore(path: string) {
  const db = new DatabaseSync(path, { timeout: 3000, enableForeignKeyConstraints: true })
  try {
    migrate(db)

    const columns = 'id, title, planned_date AS date, created_at AS createdAt, done, goal_id AS goalId, predecessor_id AS predecessorId'
    const list = db.prepare(`SELECT ${columns} FROM tasks ORDER BY id`)
    const create = db.prepare(`
      INSERT INTO tasks (title, planned_date, created_at, goal_id)
      VALUES (?, ?, ?, ?) RETURNING ${columns}
    `)
    const update = db.prepare(`
      UPDATE tasks SET title = ?, planned_date = ?, done = ?, description = ?, goal_id = ?
      WHERE id = ? RETURNING ${columns}
    `)
    const setDone = db.prepare(`UPDATE tasks SET done = ? WHERE id = ? RETURNING ${columns}`)
    const predecessorTrail = `
      WITH RECURSIVE trail(id, predecessor_id, done) AS (
        SELECT id, predecessor_id, done FROM tasks WHERE id = ?
        UNION
        SELECT tasks.id, tasks.predecessor_id, tasks.done
        FROM tasks JOIN trail ON tasks.id = trail.predecessor_id
      )
    `
    const wouldCycle = db.prepare(predecessorTrail + 'SELECT 1 FROM trail WHERE id = ?')
    const blocker = db.prepare(predecessorTrail + 'SELECT 1 FROM trail WHERE id <> ? AND done = 0 LIMIT 1')
    const taskStatus = db.prepare('SELECT done, planned_date AS date, goal_id AS goalId FROM tasks WHERE id = ?')
    const completion = db.prepare('UPDATE tasks SET completed_at = ?, completion_due = ? WHERE id = ?')
    const recordMove = db.prepare('INSERT INTO task_reschedules (task_id, from_date, to_date, changed_at) VALUES (?, ?, ?, ?)')
    const reportTasks = db.prepare(`SELECT ${columns}, completed_at AS completedAt, completion_due AS completionDue FROM tasks ORDER BY id`)
    const reportLinks = db.prepare('SELECT task_id AS taskId, tag_id AS tagId FROM task_tag_links')
    const reportMoves = db.prepare('SELECT task_id AS taskId, from_date AS fromDate, to_date AS toDate, changed_at AS changedAt FROM task_reschedules ORDER BY id')

    function updateStatistics(row: StoredTask, before: { done: number; date: string }) {
      const now = new Date().toISOString()
      if (before.date !== row.date) recordMove.run(row.id, before.date, row.date, now)
      if (before.done !== row.done) completion.run(row.done ? now : null, row.done ? row.date : null, row.id)
    }
    const setPredecessor = db.prepare(`UPDATE tasks SET predecessor_id = ? WHERE id = ? RETURNING ${columns}`)
    const otherSuccessor = db.prepare('SELECT 1 FROM tasks WHERE predecessor_id = ? AND id <> ?')

    function inTransaction<T>(action: () => T, mode: 'read' | 'write' = 'write'): T {
      db.exec(mode === 'read' ? 'BEGIN DEFERRED' : 'BEGIN IMMEDIATE')
      try {
        const result = action()
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }

    function requireUnblocked(taskId: number, done: boolean) {
      if (done && blocker.get(taskId, taskId)) throw new Error('Сначала завершите предыдущие задачи цепочки.')
    }
    const storageKeys = db.prepare('SELECT storage_key AS storageKey FROM task_attachments WHERE task_id = ?')
    const removeTask = db.prepare('DELETE FROM tasks WHERE id = ?')
    const listGoals = db.prepare('SELECT id, title, color FROM goals ORDER BY id')
    const createGoal = db.prepare('INSERT INTO goals (title, color) VALUES (?, ?) RETURNING id, title, color')
    const setGoalColor = db.prepare('UPDATE goals SET color = ? WHERE id = ? RETURNING id, title, color')
    const removeGoal = db.prepare('DELETE FROM goals WHERE id = ?')
    const details = db.prepare('SELECT description FROM tasks WHERE id = ?')
    const availableTags = db.prepare('SELECT id, name FROM task_tags ORDER BY id')
    const tagsForTask = db.prepare(`
      SELECT tags.id, tags.name FROM task_tags AS tags
      JOIN task_tag_links AS links ON links.tag_id = tags.id
      WHERE links.task_id = ? ORDER BY tags.id
    `)
    const createTag = db.prepare('INSERT OR IGNORE INTO task_tags (name, name_key) VALUES (?, ?)')
    const linkTag = db.prepare(`
      INSERT OR IGNORE INTO task_tag_links (task_id, tag_id) SELECT ?, id FROM task_tags WHERE name_key = ?
    `)
    const unlinkTag = db.prepare('DELETE FROM task_tag_links WHERE task_id = ? AND tag_id = ?')

    function taskTags(taskId: number): TaskTags {
      return { tags: tagsForTask.all(taskId) as TaskTag[], availableTags: availableTags.all() as TaskTag[] }
    }
    const entryColumns = 'id, kind, text, minutes, done, created_at AS createdAt'
    const entries = db.prepare(`SELECT ${entryColumns} FROM task_entries WHERE task_id = ? ORDER BY id`)
    const addEntry = db.prepare(`
      INSERT INTO task_entries (task_id, kind, text, minutes, created_at)
      VALUES (?, ?, ?, ?, ?) RETURNING ${entryColumns}
    `)
    const setSubtaskDone = db.prepare(`
      UPDATE task_entries SET done = ? WHERE task_id = ? AND id = ? AND kind = 'subtask'
      RETURNING ${entryColumns}
    `)
    const removeEntry = db.prepare('DELETE FROM task_entries WHERE task_id = ? AND id = ? AND kind = ?')
    const attachmentColumns = 'id, name, entry_id AS entryId'
    const attachments = db.prepare(`SELECT ${attachmentColumns} FROM task_attachments WHERE task_id = ? ORDER BY id`)
    const insertAttachment = db.prepare(`
      INSERT INTO task_attachments (task_id, name, storage_key, entry_id)
      VALUES (?, ?, ?, ?) RETURNING ${attachmentColumns}
    `)
    const attachment = db.prepare('SELECT name, storage_key AS storageKey FROM task_attachments WHERE task_id = ? AND id = ?')
    const removeAttachment = db.prepare('DELETE FROM task_attachments WHERE task_id = ? AND id = ? RETURNING storage_key AS storageKey')
    const reserveCopy = db.prepare(`
      INSERT INTO attachment_cleanup (storage_key)
      SELECT ? WHERE NOT EXISTS (SELECT 1 FROM task_attachments WHERE storage_key = ?)
    `)
    const pendingCopies = db.prepare('SELECT storage_key AS storageKey FROM attachment_cleanup')
    const canDiscardCopy = db.prepare(`
      SELECT 1 FROM attachment_cleanup AS pending WHERE pending.storage_key = ?
        AND NOT EXISTS (SELECT 1 FROM task_attachments WHERE storage_key = pending.storage_key)
    `)
    const finishCleanup = db.prepare('DELETE FROM attachment_cleanup WHERE storage_key = ?')

    function registerAttachment(taskId: number, file: StoredFile, entryId: number | null): TaskAttachment {
      const saved = insertAttachment.get(taskId, file.name, file.storageKey, entryId) as TaskAttachment
      finishCleanup.run(file.storageKey)
      return saved
    }

    function taskOverview(id: number): Pick<TaskDetails, 'description'> {
      if (!validId(id)) throw new Error('Некорректный идентификатор задачи.')
      const row = details.get(id) as Pick<TaskDetails, 'description'> | undefined
      if (!row) throw new Error('Задача не найдена.')
      return row
    }

    return {
      backupTo: (destination: string) => backup(db, destination),
      backupAttachments: () => db.prepare('SELECT name, storage_key AS storageKey FROM task_attachments').all() as StoredFile[],
      list: () => (list.all() as StoredTask[]).map(toTask),
      statistics(): Statistics {
        return inTransaction(() => ({
          tasks: (reportTasks.all() as (StoredTask & { completedAt: string | null; completionDue: string | null })[])
            .map((row) => ({ ...row, done: row.done === 1 })),
          goals: listGoals.all() as Goal[],
          tags: availableTags.all() as TaskTag[],
          links: reportLinks.all() as Statistics['links'],
          reschedules: reportMoves.all() as TaskReschedule[],
        }), 'read')
      },
      create(input: NewTask): Task {
        const { title, date } = taskDetails(input)
        const goalId = input.goalId ?? null
        if (goalId !== null && !validId(goalId)) throw new Error('Некорректная цель задачи.')
        return toTask(create.get(title, date, new Date().toISOString(), goalId) as StoredTask)
      },
      listGoals: () => listGoals.all() as Goal[],
      createGoal(value: string): Goal {
        if (typeof value !== 'string') throw new Error('Некорректное название цели.')
        const title = value.trim()
        if (!title || title.length > goalTitleLimit) throw new Error('Некорректное название цели.')
        return createGoal.get(title, defaultGoalColor) as Goal
      },
      setGoalColor(id: number, color: unknown): Goal {
        if (!validId(id) || !isSelectableGoalColor(color)) throw new Error('Некорректный цвет цели.')
        const goal = setGoalColor.get(color, id) as Goal | undefined
        if (!goal) throw new Error('Цель не найдена.')
        return goal
      },
      removeGoal(id: number) {
        if (!validId(id)) throw new Error('Некорректный идентификатор цели.')
        removeGoal.run(id)
      },
      update(input: TaskUpdate): Task {
        const { title, date } = taskDetails(input)
        if (!validId(input.id) || typeof input.done !== 'boolean' ||
            typeof input.description !== 'string' || input.description.length > taskTextLimit ||
            (input.goalId != null && !validId(input.goalId))) {
          throw new Error('Некорректные данные задачи.')
        }
        return inTransaction(() => {
          const before = taskStatus.get(input.id) as { done: number; date: string; goalId: number | null } | undefined
          if (!before) throw new Error('Задача не найдена.')
          requireUnblocked(input.id, input.done && before.done !== 1)
          const goalId = input.goalId === undefined ? before.goalId : input.goalId
          const row = update.get(title, date, Number(input.done), input.description, goalId, input.id) as StoredTask | undefined
          if (!row) throw new Error('Задача не найдена.')
          updateStatistics(row, before)
          return toTask(row)
        })
      },
      setDone(taskId: number, done: boolean): Task {
        if (!validId(taskId) || typeof done !== 'boolean') throw new Error('Некорректный статус задачи.')
        return inTransaction(() => {
          const before = taskStatus.get(taskId) as { done: number; date: string } | undefined
          if (!before) throw new Error('Задача не найдена.')
          requireUnblocked(taskId, done && before.done !== 1)
          const row = setDone.get(Number(done), taskId) as StoredTask | undefined
          if (!row) throw new Error('Задача не найдена.')
          updateStatistics(row, before)
          return toTask(row)
        })
      },
      setPredecessor(taskId: number, predecessorId: number | null): Task {
        if (!validId(taskId) || (predecessorId !== null && !validId(predecessorId))) {
          throw new Error('Некорректная зависимость.')
        }
        return inTransaction(() => {
          if (predecessorId !== null) {
            taskOverview(predecessorId)
            if (wouldCycle.get(predecessorId, taskId)) throw new Error('Эта зависимость создаёт цикл.')
            if (otherSuccessor.get(predecessorId, taskId)) throw new Error('У этой задачи уже есть следующий этап.')
          }
          const row = setPredecessor.get(predecessorId, taskId) as StoredTask | undefined
          if (!row) throw new Error('Задача не найдена.')
          return toTask(row)
        })
      },
      remove(taskId: number): string[] {
        if (!validId(taskId)) throw new Error('Некорректный идентификатор задачи.')
        return inTransaction(() => {
          const files = storageKeys.all(taskId) as { storageKey: string }[]
          removeTask.run(taskId)
          return files.map(({ storageKey }) => storageKey)
        })
      },
      details(taskId: number): TaskDetails {
        return {
          ...taskOverview(taskId),
          ...taskTags(taskId),
          entries: (entries.all(taskId) as StoredEntry[]).map(toEntry),
          attachments: attachments.all(taskId) as TaskAttachment[],
        }
      },
      addTag(taskId: number, value: unknown): TaskTags {
        const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
        if (!name || name.length > taskTagLimit) throw new Error('Некорректное название тега.')
        return inTransaction(() => {
          taskOverview(taskId)
          const key = tagKey(name)
          createTag.run(name, key)
          linkTag.run(taskId, key)
          return taskTags(taskId)
        })
      },
      removeTag(taskId: number, tagId: number): TaskTags {
        if (!validId(tagId)) throw new Error('Некорректный идентификатор тега.')
        return inTransaction(() => {
          taskOverview(taskId)
          unlinkTag.run(taskId, tagId)
          return taskTags(taskId)
        })
      },
      addEntry(input: NewEntry): TaskEntry {
        if (!validId(input?.taskId) ||
            !['subtask', 'time'].includes(input.kind) ||
            typeof input.text !== 'string' || input.text.length > taskTextLimit) {
          throw new Error('Некорректная запись.')
        }
        const text = input.text.trim()
        const minutes = input.kind === 'time' ? input.minutes : null
        if (input.kind === 'time' ? !Number.isSafeInteger(input.minutes) || input.minutes <= 0 : !text) {
          throw new Error('Укажите текст записи или продолжительность.')
        }
        return toEntry(addEntry.get(input.taskId, input.kind, text, minutes, new Date().toISOString()) as StoredEntry)
      },
      setSubtaskDone(taskId: number, entryId: number, done: boolean): TaskEntry {
        if (!validId(taskId) || !validId(entryId) || typeof done !== 'boolean') {
          throw new Error('Некорректные данные подзадачи.')
        }
        const row = setSubtaskDone.get(Number(done), taskId, entryId) as StoredEntry | undefined
        if (!row) throw new Error('Подзадача не найдена.')
        return toEntry(row)
      },
      removeSubtask(taskId: number, entryId: number) {
        if (!validId(taskId) || !validId(entryId)) throw new Error('Некорректный идентификатор подзадачи.')
        removeEntry.run(taskId, entryId, 'subtask')
      },
      removeTime(taskId: number, entryId: number) {
        if (!validId(taskId) || !validId(entryId)) throw new Error('Некорректный идентификатор записи времени.')
        removeEntry.run(taskId, entryId, 'time')
      },
      addNote(taskId: number, value: string, files: StoredFile[]): SavedNote {
        if (!validId(taskId) || typeof value !== 'string' || value.length > taskTextLimit) {
          throw new Error('Некорректная заметка.')
        }
        const text = value.trim()
        if (!text && files.length === 0) throw new Error('Добавьте текст или вложение.')

        return inTransaction(() => {
          const entry = toEntry(addEntry.get(taskId, 'note', text, null, new Date().toISOString()) as StoredEntry)
          const attachments = files.map((file) => registerAttachment(taskId, file, entry.id))
          return { entry, attachments }
        })
      },
      reserveAttachmentCopy(storageKey: string) {
        if (!reserveCopy.run(storageKey, storageKey).changes) {
          throw new Error('Не удалось зарезервировать место для вложения.')
        }
      },
      pendingAttachmentCleanup: () =>
        (pendingCopies.all() as { storageKey: string }[]).map(({ storageKey }) => storageKey),
      canDiscardAttachmentCopy: (storageKey: string) => Boolean(canDiscardCopy.get(storageKey)),
      finishAttachmentCleanup: (storageKey: string) => { finishCleanup.run(storageKey) },
      addAttachment(taskId: number, file: StoredFile): TaskAttachment {
        return inTransaction(() => registerAttachment(taskId, file, null))
      },
      attachment(taskId: number, attachmentId: number) {
        if (!validId(taskId) || !validId(attachmentId)) throw new Error('Некорректный идентификатор вложения.')
        const row = attachment.get(taskId, attachmentId) as { name: string; storageKey: string } | undefined
        if (!row) throw new Error('Вложение не найдено.')
        return row
      },
      removeAttachment(taskId: number, attachmentId: number): string | undefined {
        if (!validId(taskId) || !validId(attachmentId)) throw new Error('Некорректный идентификатор вложения.')
        const row = removeAttachment.get(taskId, attachmentId) as { storageKey: string } | undefined
        return row?.storageKey
      },
      close: () => db.close(),
    }
  } catch (error) {
    db.close()
    throw error
  }
}
