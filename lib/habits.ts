export type Habit = {
  id: string
  name: string
  color: string
  position: number
  user_id?: string
  break_habit?: boolean
  frequency_days?: number
  period?: "daily" | "weekly"
  archived?: boolean
  archived_at?: string
}

export type HabitDayRecord = {
  id: string
  habit_id: string
  date: string
}

export type HabitDayStatus = "empty" | "done" | "skipped"

export const COLOR_PALETTE = [
  // Original 10 (Legacy Support)
  { name: "neon-green", value: "#00FF94", hue: 150 },
  { name: "neon-cyan", value: "#00F0FF", hue: 180 },
  { name: "electric-blue", value: "#2979FF", hue: 220 },
  { name: "deep-purple", value: "#651FFF", hue: 260 },
  { name: "neon-violet", value: "#D500F9", hue: 290 },
  { name: "hot-pink", value: "#FF00E6", hue: 320 },
  { name: "bright-red", value: "#FF1744", hue: 350 },
  { name: "neon-orange", value: "#FF6D00", hue: 30 },
  { name: "bright-yellow", value: "#FFD600", hue: 50 },
  { name: "lime", value: "#C6FF00", hue: 80 },
  // 10 New Neon Colors
  { name: "cyber-grape", value: "#9D00FF", hue: 275 },
  { name: "toxic-green", value: "#39FF14", hue: 120 },
  { name: "laser-lemon", value: "#FFFF00", hue: 60 },
  { name: "plasma-blue", value: "#00BFFF", hue: 195 },
  { name: "hacker-green", value: "#00FF00", hue: 120 },
  { name: "synth-pink", value: "#FF0090", hue: 325 },
  { name: "flux-amber", value: "#FFBF00", hue: 45 },
  { name: "ultraviolet", value: "#7F00FF", hue: 270 },
  { name: "radioactive-teal", value: "#00FFEF", hue: 175 },
  { name: "matrix-red", value: "#FF003C", hue: 345 },
]

export function getHabitColor(name: string) {
  return COLOR_PALETTE.find((color) => color.name === name)
}

export function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

export function dayFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number)
  return new Date(year, month - 1, day, 12)
}

export function shiftDay(date: Date, offset: number) {
  const result = new Date(date)
  result.setDate(result.getDate() + offset)
  return result
}

export function habitDayKey(habitId: string, date: string) {
  return `${habitId}:${date}`
}

export function weekDays(today: Date, offset = 0) {
  const sunday = shiftDay(today, offset * 7 - today.getDay())
  return Array.from({ length: 7 }, (_, day) => shiftDay(sunday, day))
}

export function indexHabitDays(
  completions: HabitDayRecord[],
  skips: HabitDayRecord[],
  pending: ReadonlyMap<string, HabitDayStatus>,
) {
  const days = new Map<string, HabitDayStatus>()
  for (const row of skips) days.set(habitDayKey(row.habit_id, row.date), "skipped")
  for (const row of completions) days.set(habitDayKey(row.habit_id, row.date), "done")
  for (const [cell, status] of pending) days.set(cell, status)
  return days
}

export function streakShades(habits: Habit[], days: Date[], statuses: ReadonlyMap<string, HabitDayStatus>) {
  const shades = new Map<string, number>()
  const dateKeys = days.map(dateKey)
  for (const habit of habits) {
    let start = 0
    for (let index = 0; index <= dateKeys.length; index++) {
      if (index < dateKeys.length && statuses.get(habitDayKey(habit.id, dateKeys[index])) === "done") {
        continue
      }
      const length = index - start
      for (let position = start; position < index; position++) {
        shades.set(habitDayKey(habit.id, dateKeys[position]), length === 1 ? 1 : (position - start) / (length - 1))
      }
      start = index + 1
    }
  }
  return shades
}
