"use client"

import { Check, Circle, Minus, Pencil, Plus } from "lucide-react"
import { getHabitColor, type Habit, type HabitDayStatus } from "@/lib/habits"

type TodayItem = {
  habit: Habit
  status: HabitDayStatus
  saving: boolean
  weekCount: number
  streak: number
}

type Props = {
  date: string
  items: TodayItem[]
  archived: boolean
  onToggle: (habit: Habit) => void
  onEdit: (habit: Habit) => void
  onDetails: (id: string) => void
  onCreate: () => void
}

export function HabitToday({ date, items, archived, onToggle, onEdit, onDetails, onCreate }: Props) {
  const done = items.filter(({ status }) => status === "done").length

  return (
    <section className="mx-auto w-full max-w-lg space-y-3 px-3 pt-3 pb-5">
      <div className="rounded-2xl border border-neutral-800 bg-card px-4 py-3">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-neutral-400 first-letter:uppercase">{date}</p>
            <h2 className="mt-0.5 text-2xl leading-tight font-semibold">{archived ? "Arquivados" : "Hoje"}</h2>
          </div>
          {!archived && items.length > 0 && (
            <p className="shrink-0 text-sm text-neutral-300" aria-live="polite">
              <strong className="font-semibold text-green-400 tabular-nums">{done}/{items.length}</strong> feitos
            </p>
          )}
        </div>
        {!archived && items.length > 0 && (
          <progress
            className="orbit-progress mt-2 block h-1.5 w-full"
            max={items.length}
            value={done}
            aria-label="Hábitos concluídos hoje"
          />
        )}
      </div>

      {items.length === 0 && (
        <div className="rounded-xl border border-dashed border-neutral-700 px-4 py-6 text-center">
          <p className="font-medium">{archived ? "Nenhum hábito arquivado" : "Comece pelo seu primeiro hábito"}</p>
          {!archived && (
            <button onClick={onCreate} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-green-400 px-4 font-semibold text-black">
              <Plus size={17} aria-hidden="true" /> Criar hábito
            </button>
          )}
        </div>
      )}

      <ul className="space-y-2" aria-label={archived ? "Hábitos arquivados" : "Hábitos de hoje"}>
        {items.map(({ habit, status, saving, weekCount, streak }) => {
          const color = getHabitColor(habit.color)?.value ?? "#6be699"
          const statusText = status === "skipped" ? "Pulado hoje" : status === "done" ? "Feito hoje" : null
          const goal = habit.period === "weekly" && habit.frequency_days
            ? `${weekCount}/${habit.frequency_days} na semana`
            : streak > 0 ? `${streak} ${streak === 1 ? "dia seguido" : "dias seguidos"}` : null
          const subtitle = [statusText, goal].filter(Boolean).join(" · ")
          const action = status === "done" ? "Desmarcar" : status === "skipped" ? "Retomar" : "Marcar"
          const StatusIcon = status === "done" ? Check : status === "skipped" ? Minus : Circle

          return (
            <li key={habit.id} className="flex min-h-14 items-center gap-1 rounded-xl border border-neutral-800 bg-card px-1.5">
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-1.5 py-2 text-left"
                onClick={() => onDetails(habit.id)}
                aria-label={`Ver histórico de ${habit.name}`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block [overflow-wrap:anywhere] text-[0.9375rem] leading-tight font-medium">{habit.name}</span>
                  {subtitle && <span className="mt-0.5 block text-xs leading-tight text-neutral-400">{subtitle}</span>}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onEdit(habit)}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-white"
                aria-label={`Editar ${habit.name}`}
              >
                <Pencil size={16} aria-hidden="true" />
              </button>
              {!archived && (
                <button
                  type="button"
                  onClick={() => onToggle(habit)}
                  disabled={saving}
                  className={`grid size-11 shrink-0 place-items-center rounded-lg border disabled:opacity-60 ${status === "done" ? "border-green-400/40 bg-green-400/10 text-green-300" : "border-neutral-700 text-neutral-300"}`}
                  aria-label={`${action} ${habit.name}`}
                  aria-pressed={status === "done"}
                  aria-busy={saving}
                >
                  <StatusIcon size={20} aria-hidden="true" />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
