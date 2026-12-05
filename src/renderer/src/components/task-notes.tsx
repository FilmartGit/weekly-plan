import { NotebookPen, Paperclip, Plus, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { TaskAccordion } from '@/components/task-accordion'
import { TaskAttachmentRow } from '@/components/task-attachment'
import { Button } from '@/components/ui/button'
import { entryTimestamp } from '@/lib/calendar'
import { taskTextLimit, type NoteFiles, type TaskAttachment, type TaskEntry } from '../../../shared/tasks'

type Props = {
  notes: TaskEntry[]
  attachments: TaskAttachment[]
  files: NoteFiles | null
  busy: boolean
  onChooseFiles: () => void
  onClearFiles: () => void
  onAdd: (text: string) => Promise<boolean>
  onOpen: (id: number) => void
  onRemoveAttachment: (file: TaskAttachment, trigger: HTMLButtonElement) => void
}

export function TaskNotes({ notes, attachments, files, busy, onChooseFiles, onClearFiles, onAdd, onOpen, onRemoveAttachment }: Props) {
  const [text, setText] = useState('')
  const empty = !text.trim() && !files

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!empty && await onAdd(text)) setText('')
  }

  return (
    <TaskAccordion title="Заметки и комментарии" icon={NotebookPen} summary={notes.length}>
      {notes.length > 0 && (
        <ul className="task-entry-list detail-list task-note-list">
          {notes.map((note) => (
            <li key={note.id}>
              {note.text && <p className="task-entry-text">{note.text}</p>}
              {attachments.filter((file) => file.entryId === note.id).map((file) => (
                <TaskAttachmentRow key={file.id} file={file} busy={busy} onOpen={onOpen} onRemove={onRemoveAttachment} />
              ))}
              <time className="task-meta" dateTime={note.createdAt}>
                {entryTimestamp.format(new Date(note.createdAt))}
              </time>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => void add(event)}>
        <fieldset className="entry-fields" disabled={busy}>
          <textarea className="task-textarea" aria-label="Новая заметка" placeholder="Новая заметка"
            value={text} maxLength={taskTextLimit} onChange={(event) => setText(event.target.value)} />
          {files && (
            <div className="note-draft-files">
              <ul aria-label="Выбранные файлы">
                {files.names.map((name, index) => <li key={index}>{name}</li>)}
              </ul>
              <Button type="button" variant="ghost" size="icon-sm" onClick={onClearFiles}
                aria-label="Убрать выбранные файлы" title="Убрать выбранные файлы"><X aria-hidden="true" /></Button>
            </div>
          )}
          <div className="task-form-actions">
            <Button type="button" variant="outline" size="icon-sm" onClick={onChooseFiles}
              aria-label="Прикрепить файл к заметке" title="Прикрепить файл к заметке"><Paperclip aria-hidden="true" /></Button>
            <Button type="submit" size="icon-sm" disabled={empty} aria-label="Добавить заметку" title="Добавить заметку">
              <Plus aria-hidden="true" />
            </Button>
          </div>
        </fieldset>
      </form>
    </TaskAccordion>
  )
}
