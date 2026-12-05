export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const entryTimestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

const monthName = new Intl.DateTimeFormat('ru-RU', { month: 'long' })
export const longDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
export const fullDate = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })

export function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return date.getFullYear() + '-' + month + '-' + day
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7))
}

export function shiftMonth(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1)
}

export function monthDays(month: Date): Date[] {
  const first = shiftMonth(month, 0)
  const start = startOfWeek(first)
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const leadingDays = (first.getDay() + 6) % 7
  const cells = Math.ceil((leadingDays + length) / 7) * 7

  return Array.from({ length: cells }, (_, index) => addDays(start, index))
}

export function formatMonth(date: Date): string {
  const month = monthName.format(date)
  return month[0].toUpperCase() + month.slice(1)
}

export function formatWeek(start: Date): string {
  const end = addDays(start, 6)
  const first = start.getMonth() === end.getMonth() ? start.getDate() : shortDate.format(start)
  return first + ' – ' + shortDate.format(end)
}
