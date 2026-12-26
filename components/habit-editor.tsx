"use client"

import { useEffect, useRef, useState } from "react"
import { Archive, ArchiveRestore, Check, Trash2, X } from "lucide-react"
import { COLOR_PALETTE, type Habit } from "@/lib/habits"
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle,
} from "@/components/ui/dialog"

export type HabitDraft = {
  name: string
  color: string
  period: "daily" | "weekly"
  frequency_days: number
  break_habit: boolean
}

type Props = {
  habit: Habit | null
  busy: boolean
  onClose: () => void
  onSave: (draft: HabitDraft) => void
  onArchive: () => void
  onDelete: () => void
}

export function HabitEditor({ habit, busy, onClose, onSave, onArchive, onDelete }: Props) {
  const content = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<HabitDraft>(() => ({
    name: habit?.name ?? "",
    color: habit?.color ?? "neon-green",
    period: habit?.period ?? "daily",
    frequency_days: habit?.period === "weekly" ? habit.frequency_days || 3 : 3,
    break_habit: habit?.break_habit ?? false,
  }))
  const title = habit ? "Editar hábito" : "Novo hábito"

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const fitViewport = () => {
      content.current?.style.setProperty("--orbit-viewport-height", `${viewport.height}px`)
      content.current?.style.setProperty("--orbit-viewport-top", `${viewport.offsetTop}px`)
    }
    const frame = requestAnimationFrame(fitViewport)
    viewport.addEventListener("resize", fitViewport)
    viewport.addEventListener("scroll", fitViewport)
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener("resize", fitViewport)
      viewport.removeEventListener("scroll", fitViewport)
    }
  }, [])

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent ref={content} showCloseButton={false} className="orbit-sheet max-w-[calc(100%-1rem)] gap-0 overflow-hidden p-0 sm:max-w-md">
        <div className="flex items-center justify-between gap-2 border-b border-neutral-800 px-4 py-1.5">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">Nome, frequência e cor do hábito</DialogDescription>
          <DialogClose asChild>
            <button type="button" aria-label="Fechar" disabled={busy} className="grid size-11 place-items-center rounded-lg text-neutral-300 hover:bg-neutral-800">
              <X size={19} aria-hidden="true" />
            </button>
          </DialogClose>
        </div>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const name = draft.name.trim()
            if (name && !busy) onSave({ ...draft, name, frequency_days: draft.period === "daily" ? 1 : draft.frequency_days })
          }}
        >
          <fieldset disabled={busy} className="min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
            <label className="block space-y-1">
              <span className="text-sm font-medium">Nome</span>
              <input
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="Ex. Ler, caminhar, beber água"
                required
                className="block min-h-11 w-full rounded-lg border border-neutral-700 bg-card px-3 text-base"
              />
            </label>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Frequência</legend>
              <div className="flex gap-2">
                {(["daily", "weekly"] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    aria-pressed={draft.period === period}
                    onClick={() => setDraft({ ...draft, period })}
                    className={`min-h-11 flex-1 rounded-lg border px-2 text-sm ${draft.period === period ? "border-green-400/60 bg-green-400/10 text-green-300" : "border-neutral-700 text-neutral-300"}`}
                  >
                    {period === "daily" ? "Todo dia" : "Semanal"}
                  </button>
                ))}
              </div>
              {draft.period === "weekly" && (
                <label className="flex min-h-11 items-center justify-between gap-2 text-sm text-neutral-300">
                  Dias por semana
                  <select
                    value={draft.frequency_days}
                    onChange={(event) => setDraft({ ...draft, frequency_days: Number(event.target.value) })}
                    className="min-h-11 rounded-lg border border-neutral-700 bg-card px-3 text-base text-white"
                  >
                    {Array.from({ length: 7 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
                  </select>
                </label>
              )}
            </fieldset>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Cor</legend>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))]">
                {COLOR_PALETTE.map((color) => (
                  <button
                    key={color.name}
                    type="button"
                    aria-label={color.name.replaceAll("-", " ")}
                    aria-pressed={draft.color === color.name}
                    className="grid min-h-11 place-items-center rounded-lg hover:bg-neutral-800"
                    onClick={() => setDraft({ ...draft, color: color.name })}
                  >
                    <span className="grid size-6 place-items-center rounded-full text-black" style={{ backgroundColor: color.value }} aria-hidden="true">
                      {draft.color === color.name && <Check size={16} />}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 accent-green-400"
                checked={draft.break_habit}
                onChange={(event) => setDraft({ ...draft, break_habit: event.target.checked })}
              />
              Hábito a evitar
            </label>
            {habit && (
              <div className="flex flex-wrap gap-2 border-t border-neutral-800 pt-2">
                <button type="button" className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-neutral-700 px-2 text-sm" onClick={onArchive}>
                  {habit.archived ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}
                  {habit.archived ? "Restaurar" : "Arquivar"}
                </button>
                <button type="button" className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-red-900 px-2 text-sm text-red-300" onClick={onDelete}>
                  <Trash2 size={16} aria-hidden="true" /> Excluir
                </button>
              </div>
            )}
          </fieldset>
          <div className="border-t border-neutral-800 p-3">
            <button disabled={busy || !draft.name.trim()} type="submit" className="min-h-11 w-full rounded-lg bg-green-400 px-4 font-semibold text-black disabled:opacity-50">
              {busy ? "Salvando…" : habit ? "Salvar" : "Criar hábito"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
