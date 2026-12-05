import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TaskAttachment } from '../../../shared/tasks'

type Props = {
  file: TaskAttachment
  busy: boolean
  onOpen: (id: number) => void
  onRemove: (file: TaskAttachment, trigger: HTMLButtonElement) => void
}

export function TaskAttachmentRow({ file, busy, onOpen, onRemove }: Props) {
  return (
    <div className="task-item-row">
      <Button className="attachment-link" variant="link" disabled={busy} onClick={() => onOpen(file.id)}>
        {file.name}
      </Button>
      <Button variant="ghost" size="icon-sm" className="task-delete-button" disabled={busy}
        aria-label={'Удалить вложение: ' + file.name} title="Удалить вложение"
        onClick={(event) => onRemove(file, event.currentTarget)}>
        <Trash2 strokeWidth={1.5} aria-hidden="true" />
      </Button>
    </div>
  )
}
