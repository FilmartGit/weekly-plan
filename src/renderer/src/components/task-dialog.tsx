import { CalendarDays, CircleCheck, Maximize, Minimize, Paperclip, Pencil, RotateCcw, Target, Trash2, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { TaskAccordion } from '@/components/task-accordion'
import { TaskAttachmentRow } from '@/components/task-attachment'
import { TaskChain } from '@/components/task-chain'
import { TaskEditor } from '@/components/task-editor'
import { TaskEntries } from '@/components/task-entries'
import { TaskTags } from '@/components/task-tags'
import { TaskNotes } from '@/components/task-notes'
import { Button } from '@/components/ui/button'
import { animateRemoval } from '@/lib/motion'
import { dateFromKey, fullDate } from '@/lib/calendar'
import type { NewEntry, NoteFiles, Task, TaskDetails, TaskUpdate } from '../../../shared/tasks'
import type { Goal } from '../../../shared/goals'

type Props = {
  task: Task
  goals: Goal[]
  goalTitle: string | null
  sequence: Task[]
  predecessorOptions: Task[]
  blocker?: Task
  celebration?: ReactNode
  onClose: () => void
  onSaved: (task: Task) => void
  onRemoved: (task: Task) => void
}
const leftSections = ['subtask', 'time'] as const
const iconStroke = 1.5
type RemovalTarget = { kind: 'task' } | { kind: 'subtask' | 'time' | 'attachment'; id: number; label: string }

export function TaskDialog({ task, goals, goalTitle, sequence, predecessorOptions, blocker, celebration, onClose, onSaved, onRemoved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opened = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const removalTrigger = useRef<HTMLButtonElement>(null)
  const completionButton = useRef<HTMLButtonElement>(null)
  const writing = useRef(false)
  const [details, setDetails] = useState<TaskDetails | null>(null)
  const [noteFiles, setNoteFiles] = useState<NoteFiles | null>(null)
  const [editing, setEditing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [removal, setRemoval] = useState<RemovalTarget | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const taskAttachments = details?.attachments.filter((file) => file.entryId === null) ?? []
  const confirmingRemoval = removal !== null
  const removalLabels = { subtask: 'подзадачу', time: 'запись времени', attachment: 'вложение' }
  const removalMessage = removal?.kind === 'task'
    ? 'Удалить задачу вместе с заметками, подзадачами и вложениями?'
    : removal && 'Удалить ' + removalLabels[removal.kind] + ' «' + removal.label + '»?'

  useEffect(() => {
    const element = dialog.current
    if (element && !opened.current && (details || loadFailed)) {
      element.showModal()
      opened.current = true
      heading.current?.focus()
    }
  }, [details, loadFailed])

  useEffect(() => {
    let active = true
    void window.tasks.details(task.id).then((result) => {
      if (active) setDetails(result)
    }).catch(() => {
      if (active) setLoadFailed(true)
    })
    return () => { active = false }
  }, [task.id, loadAttempt])

  async function perform(action: () => Promise<void>, onError: string): Promise<boolean> {
    if (writing.current) return false
    writing.current = true
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await action()
      return true
    } catch {
      setError(onError)
      return false
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function finishEditing() {
    setEditing(false)
    setError('')
    requestAnimationFrame(() => editButton.current?.focus())
  }

  async function save(update: TaskUpdate) {
    const success = await perform(async () => {
      const saved = await window.tasks.update(update)
      onSaved(saved)
      setDetails((current) => current && { ...current, description: update.description })
      setStatus('Изменения сохранены.')
    }, 'Не удалось сохранить изменения задачи.')
    if (success) finishEditing()
  }

  function addEntry(input: NewEntry) {
    return perform(async () => {
      const entry = await window.tasks.addEntry(input)
      setDetails((current) => current && { ...current, entries: [...current.entries, entry] })
      setStatus('Запись добавлена.')
    }, 'Не удалось добавить запись.')
  }

  function toggleSubtask(id: number, done: boolean) {
    void perform(async () => {
      const entry = await window.tasks.setSubtaskDone(task.id, id, done)
      setDetails((current) => current && {
        ...current,
        entries: current.entries.map((item) => item.id === id ? entry : item),
      })
    }, 'Не удалось изменить статус подзадачи.')
  }

  function attachFile() {
    void perform(async () => {
      const file = await window.tasks.attachFile(task.id)
      if (!file) return
      setDetails((current) => current && { ...current, attachments: [...current.attachments, file] })
      setStatus('Файл прикреплён.')
    }, 'Не удалось прикрепить файл.')
  }

  function chooseNoteFiles() {
    void perform(async () => {
      const files = await window.tasks.chooseNoteFiles(task.id)
      if (files) setNoteFiles(files)
    }, 'Не удалось выбрать файлы для заметки.')
  }

  function addNote(text: string) {
    return perform(async () => {
      const { entry, attachments } = await window.tasks.addNote({
        taskId: task.id,
        text,
        fileToken: noteFiles?.token ?? null,
      })
      setDetails((current) => current && {
        ...current,
        entries: [...current.entries, entry],
        attachments: [...current.attachments, ...attachments],
      })
      setNoteFiles(null)
      setStatus('Заметка добавлена.')
    }, 'Не удалось сохранить заметку или скопировать файлы.')
  }

  function openAttachment(id: number) {
    void perform(() => window.tasks.openAttachment(task.id, id), 'Не удалось открыть файл.')
  }

  async function toggleDone() {
    const done = !task.done
    const success = await perform(async () => {
      onSaved(await window.tasks.setDone(task.id, done))
      setStatus(done ? 'Задача выполнена.' : 'Задача возвращена в план.')
    }, 'Не удалось изменить статус задачи.')
    if (success) requestAnimationFrame(() => completionButton.current?.focus())
  }

  function requestRemoval(target: RemovalTarget, trigger: HTMLButtonElement) {
    removalTrigger.current = trigger
    setError('')
    setRemoval(target)
  }

  function finishRemoval() {
    setRemoval(null)
    setError('')
    const trigger = removalTrigger.current
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus()
      else heading.current?.focus({ preventScroll: true })
    })
  }

  async function confirmRemoval() {
    if (!removal) return
    if (removal.kind === 'task') {
      if (await perform(async () => {
        await window.tasks.remove(task.id)
        await animateRemoval(dialog.current)
      }, 'Не удалось удалить задачу.')) onRemoved(task)
      return
    }

    const { kind, id } = removal
    const success = await perform(async () => {
      if (kind !== 'attachment') {
        if (kind === 'time') await window.tasks.removeTime(task.id, id)
        else await window.tasks.removeSubtask(task.id, id)
        setDetails((current) => current && { ...current, entries: current.entries.filter((entry) => entry.id !== id) })
        setStatus(kind === 'time' ? 'Запись времени удалена.' : 'Подзадача удалена.')
      } else {
        await window.tasks.removeAttachment(task.id, id)
        setDetails((current) => current && { ...current, attachments: current.attachments.filter((file) => file.id !== id) })
        setStatus('Вложение удалено.')
      }
    }, 'Не удалось удалить ' + removalLabels[kind] + '.')
    if (success) finishRemoval()
  }

  return (
    <dialog className="task-dialog" data-expanded={expanded || undefined} ref={dialog} aria-labelledby="task-dialog-title"
      onClose={onClose} onCancel={(event) => {
        if (writing.current || confirmingRemoval) event.preventDefault()
        if (!writing.current && confirmingRemoval) finishRemoval()
      }}>
      {celebration}
      <header className="task-dialog-header">
        <div className="task-dialog-title-block">
          <h2 id="task-dialog-title" tabIndex={-1} ref={heading}>{task.title}</h2>
          <div className="task-dialog-meta">
            <span className="detail-status" data-done={task.done || undefined}>
              {task.done ? 'Выполнено' : blocker ? 'Ожидает предыдущий этап' : 'Запланировано'}
            </span>
            <Button size="icon-sm" variant="outline" ref={editButton} disabled={!details || editing || busy || confirmingRemoval}
              aria-label="Изменить задачу" title="Изменить задачу" onClick={() => setEditing(true)}>
              <Pencil strokeWidth={iconStroke} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="task-dialog-actions">
          <Button variant="ghost" size="icon" aria-label={expanded ? 'Свернуть просмотр' : 'Развернуть на весь экран'}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
          </Button>
          <Button variant="ghost" size="icon" aria-label="Закрыть детали" disabled={busy}
            onClick={() => dialog.current?.close()}>
            <X strokeWidth={iconStroke} aria-hidden="true" />
          </Button>
        </div>
        {error && <p className="task-dialog-error" role="alert">{error}</p>}
      </header>
      <p className="sr-only" role="status">{status}</p>
      {!details ? (
        <div className="task-dialog-content" inert={confirmingRemoval}>
          {loadFailed ? (
            <>
              <p role="alert">Не удалось загрузить детали задачи.</p>
              <Button variant="outline" onClick={() => {
                setLoadFailed(false)
                setLoadAttempt((attempt) => attempt + 1)
              }}>Повторить</Button>
            </>
          ) : <p role="status">Загрузка деталей…</p>}
        </div>
      ) : (
        <div className="task-dialog-content" inert={confirmingRemoval}>
          {editing ? (
            <TaskEditor task={task} goals={goals} description={details.description} blocked={Boolean(blocker)}
              busy={busy} onSave={save} onCancel={finishEditing} />
          ) : (
            <section className="task-section task-overview" aria-label="Основная информация о задаче">
              <div>
                <h3>Описание</h3>
                <p className="task-description">{details.description.trim() ? details.description : 'Описание не добавлено.'}</p>
                <TaskTags tags={details.tags} availableTags={details.availableTags} busy={busy}
                  onAdd={(name) => perform(async () => {
                    const tags = await window.tasks.addTag(task.id, name)
                    setDetails((current) => current && { ...current, ...tags })
                    setStatus('Тег добавлен.')
                  }, 'Не удалось добавить тег.')}
                  onRemove={(id) => perform(async () => {
                    const tags = await window.tasks.removeTag(task.id, id)
                    setDetails((current) => current && { ...current, ...tags })
                    setStatus('Тег снят с задачи.')
                  }, 'Не удалось снять тег.')} />
              </div>
              <div className="task-overview-meta">
                <dl>
                  <dt className="sr-only">Дата завершения задачи</dt>
                  <dd><CalendarDays size={16} aria-hidden="true" /><time dateTime={task.date}>{fullDate.format(dateFromKey(task.date))}</time></dd>
                  <dt className="sr-only">Цель</dt>
                  <dd><Target size={16} aria-hidden="true" /><span>{goalTitle ?? 'Без цели'}</span></dd>
                </dl>
              </div>
            </section>
          )}
          <div className="task-detail-sections">
            {!editing && <TaskChain task={task} sequence={sequence} candidates={predecessorOptions} busy={busy}
              onSave={(id) => void perform(async () => {
                onSaved(await window.tasks.setPredecessor(task.id, id))
                setStatus('Связь сохранена.')
              }, 'Не удалось сохранить связь. Проверьте порядок задач.')} />}
            {leftSections.map((kind) => (
              <TaskEntries key={kind} kind={kind} taskId={task.id} busy={busy}
                entries={details.entries.filter((entry) => entry.kind === kind)}
                onAdd={addEntry} onToggle={toggleSubtask}
                onRemove={(entry, label, trigger) => requestRemoval({ kind, id: entry.id, label }, trigger)} />
            ))}
            <TaskAccordion title="Вложения" icon={Paperclip} summary={taskAttachments.length}>
              {taskAttachments.length > 0 && (
                <ul className="task-entry-list detail-list">
                  {taskAttachments.map((file) => (
                    <li key={file.id}>
                      <TaskAttachmentRow file={file} busy={busy} onOpen={openAttachment}
                        onRemove={(item, trigger) => requestRemoval({ kind: 'attachment', id: item.id, label: item.name }, trigger)} />
                    </li>
                  ))}
                </ul>
              )}
              <Button type="button" variant="outline" className="task-file-picker" disabled={busy} onClick={attachFile}>
                <span>Прикрепить файл</span><Paperclip aria-hidden="true" />
              </Button>
            </TaskAccordion>
            <TaskNotes notes={details.entries.filter((entry) => entry.kind === 'note')}
              attachments={details.attachments} files={noteFiles} busy={busy} onAdd={addNote}
              onChooseFiles={chooseNoteFiles} onClearFiles={() => setNoteFiles(null)} onOpen={openAttachment}
              onRemoveAttachment={(item, trigger) => requestRemoval({ kind: 'attachment', id: item.id, label: item.name }, trigger)} />
          </div>
        </div>
      )}
      <footer className="task-dialog-footer">
        {confirmingRemoval ? (
          <>
            <p id="task-remove-warning">{removalMessage}</p>
            <div className="task-dialog-actions">
              <Button variant="outline" disabled={busy} onClick={finishRemoval} autoFocus>Отмена</Button>
              <Button variant="destructive" disabled={busy} aria-describedby="task-remove-warning"
                onClick={() => void confirmRemoval()}>Удалить</Button>
            </div>
          </>
        ) : (
          <div className="task-dialog-actions">
            <Button variant={task.done ? 'outline' : 'default'} ref={completionButton} disabled={busy || editing || Boolean(blocker && !task.done)}
              onClick={() => void toggleDone()}>
              {task.done ? <RotateCcw strokeWidth={iconStroke} aria-hidden="true" /> : <CircleCheck strokeWidth={iconStroke} aria-hidden="true" />}
              {task.done ? 'Вернуть в план' : 'Отметить выполненной'}
            </Button>
            <Button variant="outline" size="icon" className="task-delete-button" disabled={busy || editing}
              aria-label="Удалить задачу" title="Удалить задачу"
              onClick={(event) => requestRemoval({ kind: 'task' }, event.currentTarget)}>
              <Trash2 strokeWidth={iconStroke} aria-hidden="true" />
            </Button>
          </div>
        )}
      </footer>
    </dialog>
  )
}
