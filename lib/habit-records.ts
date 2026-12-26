import type { Habit, HabitDayRecord, HabitDayStatus } from "@/lib/habits"
import type { createClient } from "@/lib/supabase/client"

type Client = ReturnType<typeof createClient>
type RecordTable = "habit_completions" | "habit_skips"
type DayIdentity = { user_id: string; habit_id: string; date: string }
const fields = "id,habit_id,date"

async function listDays(client: Client, table: RecordTable, userId: string, first: string, last: string) {
  const records: HabitDayRecord[] = []
  const size = 500
  for (let offset = 0; ; offset += size) {
    const { data, error } = await client.from(table)
      .select(fields)
      .eq("user_id", userId)
      .gte("date", first)
      .lte("date", last)
      .order("date")
      .order("id")
      .range(offset, offset + size - 1)
    if (error) throw error
    records.push(...data)
    if (data.length < size) return records
  }
}

export async function loadHabitData(client: Client, userId: string, first: string, last: string) {
  const [habits, completions, skips] = await Promise.all([
    client.from("habits").select("*").eq("user_id", userId).order("position").order("id"),
    listDays(client, "habit_completions", userId, first, last),
    listDays(client, "habit_skips", userId, first, last),
  ])
  if (habits.error) throw habits.error
  return { habits: habits.data as Habit[], completions, skips }
}

export async function readHabitDay(client: Client, identity: DayIdentity) {
  const [done, skipped] = await Promise.all([
    client.from("habit_completions").select(fields).match(identity).maybeSingle(),
    client.from("habit_skips").select(fields).match(identity).maybeSingle(),
  ])
  if (done.error || skipped.error) throw done.error ?? skipped.error
  return { done: done.data, skipped: skipped.data }
}

export async function writeHabitDay(
  client: Client,
  identity: DayIdentity,
  previous: HabitDayStatus,
  next: HabitDayStatus,
) {
  if (next === "empty") {
    const [done, skipped] = await Promise.all([
      client.from("habit_completions").delete().match(identity),
      client.from("habit_skips").delete().match(identity),
    ])
    if (done.error || skipped.error) throw done.error ?? skipped.error
    return { done: null, skipped: null }
  }

  const table = next === "done" ? "habit_completions" : "habit_skips"
  const { data, error } = await client.from(table)
    .upsert(identity, { onConflict: "habit_id,date", ignoreDuplicates: true })
    .select(fields).maybeSingle()
  if (error) throw error

  if (previous !== "empty") {
    const previousTable = previous === "done" ? "habit_completions" : "habit_skips"
    const removed = await client.from(previousTable).delete().match(identity)
    if (removed.error) {
      const current = await readHabitDay(client, identity)
      const previousRecord = previous === "done" ? current.done : current.skipped
      const desiredRecord = next === "done" ? current.done : current.skipped
      if (!previousRecord && desiredRecord) return current
      if (data) await client.from(table).delete().match({ ...identity, id: data.id })
      throw removed.error
    }
  }

  if (!data) return readHabitDay(client, identity)
  return { done: next === "done" ? data : null, skipped: next === "skipped" ? data : null }
}
