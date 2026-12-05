import { ChevronDown, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type Props = {
  title: string
  icon: LucideIcon
  summary?: ReactNode
  initiallyOpen?: boolean
  children: ReactNode
}

export function TaskAccordion({ title, icon: Icon, summary, initiallyOpen, children }: Props) {
  return (
    <details className="task-accordion" open={initiallyOpen}>
      <summary>
        <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
        <span>{title}</span>
        {summary !== undefined && <span className="task-accordion-count">{summary}</span>}
        <ChevronDown className="task-accordion-chevron" size={16} strokeWidth={1.7} aria-hidden="true" />
      </summary>
      <div className="task-accordion-body">{children}</div>
    </details>
  )
}
