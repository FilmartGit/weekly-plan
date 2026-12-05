export const goalTitleLimit = 200
export const goalColors = [
  { id: 'indigo', label: 'Индиго' },
  { id: 'blue', label: 'Синий' },
  { id: 'teal', label: 'Бирюзовый' },
  { id: 'green', label: 'Зелёный' },
  { id: 'amber', label: 'Янтарный' },
  { id: 'rose', label: 'Розовый' },
] as const

export const defaultGoalColor = 'gray'
export type SelectableGoalColor = (typeof goalColors)[number]['id']
export type GoalColor = SelectableGoalColor | typeof defaultGoalColor

export function isSelectableGoalColor(value: unknown): value is SelectableGoalColor {
  return goalColors.some(({ id }) => id === value)
}

export const goalChannels = {
  list: 'goals:list',
  create: 'goals:create',
  setColor: 'goals:set-color',
  remove: 'goals:remove',
} as const

export type Goal = { id: number; title: string; color: GoalColor }

export type GoalApi = {
  list(): Promise<Goal[]>
  create(title: string): Promise<Goal>
  setColor(id: number, color: SelectableGoalColor): Promise<Goal>
  remove(id: number): Promise<void>
}
