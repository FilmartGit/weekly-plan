import type { AppearanceApi } from '../../shared/appearance'
import type { BackupApi } from '../../shared/backup'
import type { GoalApi } from '../../shared/goals'
import type { TaskApi } from '../../shared/tasks'

declare global {
  interface Window {
    tasks: TaskApi
    goals: GoalApi
    appearance: AppearanceApi
    backup: BackupApi
  }
}
