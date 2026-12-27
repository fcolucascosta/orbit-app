"use client"

import dynamic from "next/dynamic"
import { HabitToday } from "@/components/habit-today"
import { HabitEditor, type HabitDraft } from "@/components/habit-editor"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { loadHabitData, readHabitDay, writeHabitDay } from "@/lib/habit-records"
import { COLOR_PALETTE, dateKey as formatDateKey, dayFromKey, getHabitColor, habitDayKey, indexHabitDays, shiftDay, streakShades, weekDays, type Habit, type HabitDayRecord, type HabitDayStatus } from "@/lib/habits"
import type React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { toast, Toaster } from "sonner"
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Pencil,
  X,
  GripVertical,
  LogOut,
  Archive,
  ArchiveRestore,
  Shuffle,
  Ellipsis,
  CalendarDays,
  CheckCircle2,
} from "lucide-react"

const HabitAnalytics = dynamic(() => import("@/components/habit-analytics").then((module) => module.HabitAnalytics), {
  loading: () => <p role="status" className="p-6 text-neutral-300">Carregando histórico…</p>,
})

const mobileDate = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "short" })
const dateLabel = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" })
const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short" })
const weekdayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
const historyDays = 180

function formatDateDisplay(date: Date) {
  return { month: monthLabel.format(date), day: date.getDate(), dayName: weekdayLabel.format(date) }
}

export default function HabitTracker() {
  const router = useRouter()
  const [supabase] = useState(createClient)
  const [habits, setHabits] = useState<Habit[]>([])
  const [completions, setCompletions] = useState<HabitDayRecord[]>([])
  const [skips, setSkips] = useState<HabitDayRecord[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [todayKey, setTodayKey] = useState(() => formatDateKey(new Date()))
  const [daysBack, setDaysBack] = useState(0)
  const [desktopDays, setDesktopDays] = useState<7 | 14 | 30>(7)
  const gridScroller = useRef<HTMLDivElement>(null)
  const [activeCell, setActiveCell] = useState<{ habitId: string; date: string } | null>(null)
  const [editor, setEditor] = useState<Habit | "new" | null>(null)
  const [editorBusy, setEditorBusy] = useState(false)
  const editorLock = useRef(false)
  const [draggedHabit, setDraggedHabit] = useState<string | null>(null)
  const [isMobile, setIsMobile] = useState(false)
  const [mobileView, setMobileView] = useState<"today" | "history">("today")
  const [showArchived, setShowArchived] = useState(false)
  const [pending, setPending] = useState<ReadonlyMap<string, HabitDayStatus>>(new Map())
  const pendingCells = useRef(new Set<string>())
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null)
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<"day" | "week">("day")
  const [weekOffset, setWeekOffset] = useState(0)

  const today = useMemo(() => dayFromKey(todayKey), [todayKey])
  const days = useMemo(() => Array.from({ length: historyDays + 31 }, (_, index) => shiftDay(today, index - historyDays)), [today])
  const currentWeek = useMemo(() => weekDays(today).map(formatDateKey), [today])
  const statuses = useMemo(() => indexHabitDays(completions, skips, pending), [completions, skips, pending])
  const showGrid = !isMobile || mobileView === "history"
  const shades = useMemo(() => showGrid ? streakShades(habits, days, statuses) : null, [showGrid, habits, days, statuses])
  const visibleDays = isMobile ? 3 : desktopDays
  const useWeek = !isMobile && viewMode === "week"
  const maxDaysBack = historyDays - visibleDays + 1
  const currentDaysBack = Math.min(daysBack, maxDaysBack)
  const gridEnd = historyDays + 1 - currentDaysBack
  const displayDays = useWeek ? weekDays(today, weekOffset) : days.slice(gridEnd - visibleDays, gridEnd)
  const isAtEnd = useWeek ? weekOffset === 0 : currentDaysBack === 0
  const isAtStart = useWeek ? weekOffset === -25 : currentDaysBack === maxDaysBack

  useEffect(() => {
    const screen = window.matchMedia("(max-width: 767px)")
    const update = () => setIsMobile(screen.matches)
    update()
    screen.addEventListener("change", update)
    return () => screen.removeEventListener("change", update)
  }, [])

  useEffect(() => {
    const scroller = gridScroller.current
    if (scroller) scroller.scrollLeft = scroller.scrollWidth
  }, [desktopDays, isMobile, loading, showArchived, viewMode])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("orbit-desktop-days")
      if (saved === "7" || saved === "14" || saved === "30") setDesktopDays(Number(saved) as 7 | 14 | 30)
    } catch {
      // The default remains available when browser storage is disabled.
    }
  }, [])

  const changeDesktopDays = (days: 7 | 14 | 30) => {
    setDesktopDays(days)
    try {
      window.localStorage.setItem("orbit-desktop-days", String(days))
    } catch {
      // Keep the selection for this session.
    }
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const updateDay = () => {
      clearTimeout(timer)
      const now = new Date()
      setTodayKey(formatDateKey(now))
      const midnight = shiftDay(now, 1)
      midnight.setHours(0, 0, 0, 0)
      timer = setTimeout(updateDay, midnight.getTime() - now.getTime() + 100)
    }
    updateDay()
    document.addEventListener("visibilitychange", updateDay)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", updateDay)
    }
  }, [])

  const loadUserData = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const { data: { user }, error } = await supabase.auth.getUser()
      if (!user) {
        if (error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) throw error
        router.replace("/auth/login")
        return
      }
      const now = new Date()
      const data = await loadHabitData(supabase, user.id, formatDateKey(shiftDay(now, -historyDays)), formatDateKey(shiftDay(now, 30)))
      setUserId(user.id)
      setHabits(data.habits)
      setCompletions(data.completions)
      setSkips(data.skips)
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [router, supabase])

  useEffect(() => { void loadUserData() }, [loadUserData])

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" })
    if (error) {
      toast.error("Não foi possível sair. Tente de novo.")
      return
    }
    window.location.replace("/auth/login")
  }

  const getStatus = (habitId: string, date: string) => statuses.get(habitDayKey(habitId, date)) ?? "empty"
  const isHabitCompleted = (habitId: string, date: string) => getStatus(habitId, date) === "done"
  const weekCount = (habitId: string) => currentWeek.filter((date) => isHabitCompleted(habitId, date)).length

  const getStreakInfo = (habitId: string) => {
    let count = 0
    const start = getStatus(habitId, todayKey) === "empty" ? historyDays - 1 : historyDays
    for (let index = start; index >= 0; index--) {
      const status = getStatus(habitId, formatDateKey(days[index]))
      if (status === "empty") break
      if (status === "done") count++
    }
    return count
  }

  const updateHabitDay = async (habitId: string, date: string, next: HabitDayStatus) => {
    const key = habitDayKey(habitId, date)
    const previous = getStatus(habitId, date)
    if (!userId || date > formatDateKey(new Date()) || pendingCells.current.has(key) || previous === next) return

    pendingCells.current.add(key)
    setPending((current) => new Map(current).set(key, next))
    const identity = { user_id: userId, habit_id: habitId, date }
    const replaceRecord = (rows: HabitDayRecord[], record: HabitDayRecord | null) => {
      const withoutCell = rows.filter((row) => row.habit_id !== habitId || row.date !== date)
      return record ? [...withoutCell, record] : withoutCell
    }
    try {
      const result = await writeHabitDay(supabase, identity, previous, next)
      setCompletions((rows) => replaceRecord(rows, result.done))
      setSkips((rows) => replaceRecord(rows, result.skipped))
    } catch {
      try {
        const result = await readHabitDay(supabase, identity)
        setCompletions((rows) => replaceRecord(rows, result.done))
        setSkips((rows) => replaceRecord(rows, result.skipped))
      } catch {
        // Keep the last confirmed state if the connection is still down.
      }
      toast.error("Não foi possível confirmar a marcação. Tente de novo.")
    } finally {
      setPending((current) => {
        const rest = new Map(current)
        rest.delete(key)
        return rest
      })
      pendingCells.current.delete(key)
    }
  }

  const getStreakColor = (habit: Habit, date: string) => {
    const status = getStatus(habit.id, date)
    if (status === "skipped") return "#404040"
    if (status !== "done") return "var(--card)"
    const hue = getHabitColor(habit.color)?.hue ?? 120
    const intensity = shades?.get(habitDayKey(habit.id, date)) ?? 1
    const lightness = habit.break_habit ? 40 + intensity * 40 : 80 - intensity * 40
    return `hsl(${hue}, 75%, ${lightness}%)`
  }

  const handleScroll = (direction: "left" | "right") => {
    const step = direction === "left" ? 1 : -1
    if (useWeek) setWeekOffset((current) => Math.min(0, Math.max(-25, current - step)))
    else setDaysBack((current) => Math.min(maxDaysBack, Math.max(0, Math.min(current, maxDaysBack) + step)))
  }

  const saveHabit = async (draft: HabitDraft) => {
    if (!userId || !editor || editorLock.current) return
    editorLock.current = true
    setEditorBusy(true)
    try {
      const query = editor === "new"
        ? supabase.from("habits").insert({ ...draft, user_id: userId, position: Math.max(-1, ...habits.map((habit) => habit.position)) + 1 })
        : supabase.from("habits").update(draft).eq("id", editor.id)
      const { data, error } = await query.select().single()
      if (error) throw error
      setHabits((rows) => editor === "new" ? [...rows, data] : rows.map((row) => row.id === data.id ? data : row))
      setEditor(null)
      toast.success(editor === "new" ? "Hábito criado" : "Hábito atualizado")
    } catch {
      toast.error("Não foi possível salvar. Tente de novo.")
    } finally {
      setEditorBusy(false)
      editorLock.current = false
    }
  }

  const deleteHabit = async (habitId: string) => {
    if (editorLock.current) return
    editorLock.current = true
    setEditorBusy(true)
    try {
      const { error } = await supabase.from("habits").delete().eq("id", habitId)
      if (error) throw error
      setHabits((rows) => rows.filter((row) => row.id !== habitId))
      setCompletions((rows) => rows.filter((row) => row.habit_id !== habitId))
      setSkips((rows) => rows.filter((row) => row.habit_id !== habitId))
      setConfirmingDelete(null)
      toast.success("Hábito excluído")
    } catch {
      toast.error("Não foi possível excluir. Tente de novo.")
    } finally {
      setEditorBusy(false)
      editorLock.current = false
    }
  }

  const setArchived = async (habit: Habit) => {
    if (editorLock.current) return
    editorLock.current = true
    setEditorBusy(true)
    const archived = !habit.archived
    const archivedAt = archived ? new Date().toISOString() : null
    try {
      const { error } = await supabase.from("habits").update({ archived, archived_at: archivedAt }).eq("id", habit.id)
      if (error) throw error
      setHabits((rows) => rows.map((row) => row.id === habit.id ? { ...row, archived, archived_at: archivedAt ?? undefined } : row))
      setEditor(null)
      toast.success(archived ? "Hábito arquivado" : "Hábito restaurado")
    } catch {
      toast.error("Não foi possível atualizar o hábito.")
    } finally {
      setEditorBusy(false)
      editorLock.current = false
    }
  }

  const shuffleAllColors = async () => {
    if (!userId || habits.length === 0) return

    const colors = [...COLOR_PALETTE]
    for (let index = colors.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1))
      const color = colors[index]
      colors[index] = colors[swap]
      colors[swap] = color
    }
    const saved = new Map<string, string>()
    for (const [index, habit] of habits.entries()) {
      const color = colors[index % colors.length].name
      const { error } = await supabase.from("habits").update({ color }).eq("id", habit.id)
      if (!error) saved.set(habit.id, color)
    }
    setHabits((rows) => rows.map((row) => {
      const color = saved.get(row.id)
      return color ? { ...row, color } : row
    }))
    if (saved.size === habits.length) toast.success("Cores embaralhadas")
    else toast.error("Algumas cores não puderam ser salvas.")
  }

  const handleDragStart = (habitId: string) => {
    setDraggedHabit(habitId)
  }

  const handleDrop = async (targetHabitId: string) => {
    if (!draggedHabit || draggedHabit === targetHabitId) return

    const draggedIndex = habits.findIndex((h) => h.id === draggedHabit)
    const targetIndex = habits.findIndex((h) => h.id === targetHabitId)

    if (draggedIndex === -1 || targetIndex === -1) return

    const newHabits = [...habits]
    const [removed] = newHabits.splice(draggedIndex, 1)
    newHabits.splice(targetIndex, 0, removed)

    const saved = new Map<string, number>()
    for (const [position, habit] of newHabits.entries()) {
      if (habit.position === position) continue
      const { error } = await supabase.from("habits").update({ position }).eq("id", habit.id)
      if (!error) saved.set(habit.id, position)
    }
    setDraggedHabit(null)
    setHabits((rows) => rows.map((row) => ({ ...row, position: saved.get(row.id) ?? row.position }))
      .sort((left, right) => left.position - right.position || left.id.localeCompare(right.id)))
    if (newHabits.some((habit, position) => habit.position !== position && !saved.has(habit.id))) {
      toast.error("Algumas posições não puderam ser salvas.")
    }
  }

  const activeHabits = habits.filter((habit) => !habit.archived)
  const archivedHabits = habits.filter((habit) => habit.archived)
  const displayedHabits = showArchived ? archivedHabits : activeHabits

  if (loading || loadError) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-4 text-center text-white">
        <div className="w-full max-w-xs rounded-2xl border border-neutral-800 bg-card p-5">
          <img src="/logomarca.svg" width={34} height={34} alt="" className="mx-auto mb-3" />
          {loadError ? (
            <>
              <h1 className="font-semibold">Não foi possível abrir seus hábitos</h1>
              <p className="mt-2 text-sm text-neutral-400">Confira a conexão e tente novamente.</p>
              <button onClick={loadUserData} className="mt-4 min-h-11 rounded-lg bg-green-400 px-4 font-semibold text-black">Tentar novamente</button>
            </>
          ) : <p role="status" className="text-sm text-neutral-400">Carregando seus hábitos…</p>}
        </div>
      </main>
    )
  }

  const todayItems = displayedHabits.map((habit) => ({
    habit,
    status: getStatus(habit.id, todayKey),
    saving: pending.has(habitDayKey(habit.id, todayKey)),
    weekCount: weekCount(habit.id),
    streak: getStreakInfo(habit.id),
  }))

  return (
    <>
      <Toaster theme="dark" richColors position="bottom-center" mobileOffset={{ bottom: "4.25rem" }} />
      <div lang="pt-BR" className="orbit-shell flex h-dvh flex-col overflow-hidden bg-background text-white">
        <header className="orbit-header flex shrink-0 items-center justify-between gap-2 border-b border-neutral-800 bg-background px-3 py-1 md:px-6 md:py-3">
          <div className="flex items-center gap-2">
            <img src="/logomarca.svg" alt="" width={30} height={30} />
            <h1 className="text-xl font-semibold tracking-tight">Orbit</h1>
          </div>
          <div className="flex items-center gap-1.5 md:gap-3">
            <div className="hidden items-center gap-1 md:flex" aria-label="Período da grade">
              {([['day', 'Dias'], ['week', 'Semana']] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => setViewMode(mode)}
                  aria-pressed={viewMode === mode}
                  className={`min-h-11 rounded-lg px-3 text-sm font-medium ${viewMode === mode ? "bg-neutral-800 text-white" : "text-neutral-400"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {!showArchived && (
              <button
                onClick={() => setEditor("new")}
                aria-label="Novo hábito"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-green-300 hover:bg-green-400/10"
              >
                <Plus size={18} aria-hidden="true" /> Novo
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label="Mais opções" className="grid size-11 place-items-center rounded-lg text-neutral-300 hover:bg-neutral-800">
                  <Ellipsis size={22} aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52 rounded-lg">
                <DropdownMenuItem className="min-h-11" disabled={pending.size > 0} onSelect={loadUserData}>
                  Atualizar hábitos
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11" onSelect={() => setShowArchived(!showArchived)}>
                  {showArchived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
                  {showArchived ? "Hábitos ativos" : "Hábitos arquivados"}
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11" onSelect={() => router.push("/import")}>
                  <CalendarDays aria-hidden="true" /> Importar dados
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11" disabled={!habits.length} onSelect={shuffleAllColors}>
                  <Shuffle aria-hidden="true" /> Embaralhar cores
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11" onSelect={handleLogout}>
                  <LogOut aria-hidden="true" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main key={showGrid ? "grid" : "today"} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!showGrid ? (
            <HabitToday
              date={mobileDate.format(today)}
              items={todayItems}
              archived={showArchived}
              onToggle={(habit) => void updateHabitDay(habit.id, todayKey, getStatus(habit.id, todayKey) === "empty" ? "done" : "empty")}
              onEdit={setEditor}
              onDetails={setSelectedHabitId}
              onCreate={() => setEditor("new")}
            />
          ) : (
            <section className="mx-auto max-w-screen-2xl px-3 py-3 md:px-6 md:py-4" aria-label="Histórico de hábitos">
              <div className="hidden md:mb-4 md:flex md:items-end md:justify-between md:gap-6">
                <div>
                  <p className="mb-1 text-sm capitalize text-neutral-400">{mobileDate.format(today)}</p>
                  <h2 className="text-2xl font-semibold tracking-tight">{showArchived ? "Hábitos arquivados" : "Seus hábitos"}</h2>
                </div>
                {!showArchived && activeHabits.length > 0 && (
                  <div className="min-w-56 rounded-xl border border-neutral-800 bg-card px-4 py-2.5">
                    <div className="flex items-center justify-between gap-5 text-sm">
                      <span className="text-neutral-400">Concluídos hoje</span>
                      <span className="font-semibold tabular-nums text-green-300">{todayItems.filter((item) => item.status === "done").length} / {activeHabits.length}</span>
                    </div>
                    <progress className="orbit-progress mt-2 block h-1.5 w-full" max={activeHabits.length} value={todayItems.filter((item) => item.status === "done").length} aria-label="Hábitos concluídos hoje" />
                  </div>
                )}
              </div>
              <div className="mb-3 flex items-center justify-between gap-2 md:mb-0 md:rounded-t-xl md:border md:border-neutral-800 md:bg-card md:px-4 md:py-1">
                <h2 className="min-w-0 text-base font-semibold md:text-lg">{showArchived ? "Arquivados" : "Histórico"}</h2>
                <div className="flex shrink-0 items-center gap-1">
                  {!isMobile && !useWeek && (
                    <label className="mr-2 flex items-center gap-2 text-sm text-neutral-400">
                      <span className="hidden lg:inline">Exibir</span>
                      <select
                        aria-label="Quantidade de dias"
                        value={desktopDays}
                        onChange={(event) => changeDesktopDays(Number(event.target.value) as 7 | 14 | 30)}
                        className="min-h-11 rounded-lg border border-neutral-800 bg-card px-2 text-sm text-neutral-200"
                      >
                        <option value={7}>7 dias</option>
                        <option value={14}>14 dias</option>
                        <option value={30}>30 dias</option>
                      </select>
                    </label>
                  )}
                  <button
                    className="grid size-11 place-items-center rounded-lg border border-neutral-800 disabled:opacity-35"
                    onClick={() => handleScroll("left")} disabled={isAtStart} aria-label="Período anterior"
                  ><ChevronLeft size={19} aria-hidden="true" /></button>
                  <button
                    className="min-h-11 rounded-lg border border-neutral-800 px-2 text-sm disabled:opacity-50"
                    onClick={() => { setDaysBack(0); setWeekOffset(0) }} disabled={isAtEnd}
                  >Hoje</button>
                  <button
                    className="grid size-11 place-items-center rounded-lg border border-neutral-800 disabled:opacity-35"
                    onClick={() => handleScroll("right")} disabled={isAtEnd} aria-label="Próximo período"
                  ><ChevronRight size={19} aria-hidden="true" /></button>
                </div>
              </div>

              {displayedHabits.length === 0 ? (
                <p className="rounded-lg border border-neutral-800 px-4 py-6 text-center text-neutral-400">
                  {showArchived ? "Nenhum hábito arquivado" : "Crie um hábito para ver o histórico aqui"}
                </p>
              ) : (
                <div ref={gridScroller} className="md:overflow-x-auto md:rounded-b-xl md:border md:border-t-0 md:border-neutral-800 md:bg-[#151515] md:p-3">
                <div className="orbit-grid" style={{ "--orbit-columns": displayDays.length } as React.CSSProperties} onMouseLeave={() => setActiveCell(null)}>
                  <div className="orbit-grid-label flex items-center px-3 text-xs font-medium uppercase tracking-wider text-neutral-400"><span className="hidden md:inline">Hábito</span></div>
                  {displayDays.map((date) => {
                    const key = formatDateKey(date)
                    const label = formatDateDisplay(date)
                    return (
                      <div key={key} aria-current={key === todayKey ? "date" : undefined} className={`orbit-date grid content-center rounded-md text-center text-xs ${key === todayKey ? "bg-green-400/10 text-green-200" : "text-neutral-300"}`}>
                        <span className="text-[0.6875rem]">{label.dayName}</span>
                        <span className="text-sm font-semibold tabular-nums">{label.day}</span>
                        <span className="text-[0.6875rem]">{label.month}</span>
                      </div>
                    )
                  })}
                  {displayedHabits.map((habit) => {
                    const color = getHabitColor(habit.color)?.value ?? "#6be699"
                    const progress = habit.period === "weekly" && habit.frequency_days ? `${weekCount(habit.id)}/${habit.frequency_days}` : null
                    return (
                      <div key={habit.id} className="contents">
                        <div
                          draggable={!isMobile && !showArchived}
                          onDragStart={() => handleDragStart(habit.id)}
                          onDragEnd={() => setDraggedHabit(null)}
                          onDragOver={(event) => { if (draggedHabit) event.preventDefault() }}
                          onDrop={(event) => { event.preventDefault(); void handleDrop(habit.id) }}
                          className="orbit-habit-label flex min-h-12 min-w-0 items-center rounded-md bg-card"
                        >
                          <span className="hidden cursor-grab px-1.5 text-neutral-500 md:block" aria-hidden="true"><GripVertical size={16} /></span>
                          <button aria-label={`Ver histórico de ${habit.name}`} onClick={() => setSelectedHabitId(habit.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 px-1.5 text-left text-sm">
                            <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                            <span className="min-w-0 truncate">{habit.name}</span>
                            {progress && <span className="hidden shrink-0 text-xs text-neutral-400 md:inline">{progress}</span>}
                          </button>
                          <button aria-label={`Editar ${habit.name}`} onClick={() => setEditor(habit)} className="hidden size-11 shrink-0 place-items-center text-neutral-400 hover:text-white md:grid"><Pencil size={15} aria-hidden="true" /></button>
                        </div>
                        {displayDays.map((date) => {
                          const key = formatDateKey(date)
                          const status = getStatus(habit.id, key)
                          const isSaving = pending.has(habitDayKey(habit.id, key))
                          const next = status === "empty" ? "done" : status === "done" ? "skipped" : "empty"
                          const title = `${habit.name} · ${dateLabel.format(date)} · ${status === "done" ? "feito" : status === "skipped" ? "pulado" : "pendente"}`
                          return (
                            <button
                              key={key}
                              disabled={isSaving || key > todayKey}
                              onClick={() => void updateHabitDay(habit.id, key, next)}
                              aria-label={title}
                              aria-pressed={status === "done"}
                              aria-busy={isSaving}
                              data-cell-active={activeCell?.habitId === habit.id && activeCell.date === key || undefined}
                              onMouseEnter={() => setActiveCell({ habitId: habit.id, date: key })}
                              onFocus={() => setActiveCell({ habitId: habit.id, date: key })}
                              onBlur={() => setActiveCell(null)}
                              className={`orbit-cell grid min-h-12 min-w-0 place-items-center rounded-md border border-transparent disabled:opacity-60 ${key === todayKey ? "border-green-400/40" : ""}`}
                              style={{ backgroundColor: getStreakColor(habit, key) }}
                            >
                              {status === "skipped" && <span className="h-0.5 w-2 rounded bg-neutral-300" aria-hidden="true" />}
                              {status === "done" && <span className="text-sm font-bold text-black" aria-hidden="true">✓</span>}
                              {activeCell?.habitId === habit.id && activeCell.date === key && (
                                <span className="orbit-cell-tooltip" aria-hidden="true">
                                  <strong style={{ color }}>{habit.name}</strong>
                                  <span> · {dateLabel.format(date)}</span>
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )
                  })}
                  <span className="orbit-grid-label mt-1 px-1 text-xs text-neutral-400">Feitos</span>
                  {displayDays.map((date) => {
                    const key = formatDateKey(date)
                    const count = displayedHabits.filter((habit) => isHabitCompleted(habit.id, key)).length
                    return <span key={key} className="mt-1 text-center text-xs text-neutral-400 tabular-nums">{count || "–"}</span>
                  })}
                </div>
                </div>
              )}
            </section>
          )}
        </main>

        <nav aria-label="Navegação principal" className="orbit-tabbar flex shrink-0 gap-2 border-t border-neutral-800 bg-background px-3 pt-1 md:hidden">
          {([['today', 'Hoje', CheckCircle2], ['history', 'Histórico', CalendarDays]] as const).map(([view, label, Icon]) => (
            <button
              key={view}
              onClick={() => setMobileView(view)}
              aria-current={mobileView === view ? "page" : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold ${mobileView === view ? "bg-green-400/10 text-green-300" : "text-neutral-400"}`}
            ><Icon size={17} aria-hidden="true" />{label}</button>
          ))}
        </nav>
      </div>

      {editor && (
        <HabitEditor
          key={editor === "new" ? editor : editor.id}
          habit={editor === "new" ? null : editor}
          busy={editorBusy}
          onClose={() => setEditor(null)}
          onSave={saveHabit}
          onArchive={() => { if (editor !== "new") void setArchived(editor) }}
          onDelete={() => {
            if (editor === "new") return
            setConfirmingDelete(editor.id)
            setEditor(null)
          }}
        />
      )}

      <AlertDialog open={confirmingDelete !== null} onOpenChange={(open) => { if (!open && !editorBusy) setConfirmingDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir hábito?</AlertDialogTitle>
            <AlertDialogDescription>As marcações desse hábito serão excluídas permanentemente.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={editorBusy} className="min-h-11">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={editorBusy}
              className="min-h-11 bg-red-600 text-white hover:bg-red-500"
              onClick={(event) => { event.preventDefault(); if (confirmingDelete) void deleteHabit(confirmingDelete) }}
            >{editorBusy ? "Excluindo…" : "Excluir"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={selectedHabitId !== null} onOpenChange={(open) => { if (!open) setSelectedHabitId(null) }}>
        <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0 sm:max-w-4xl">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-800 px-4 py-1.5">
            <DialogTitle>Histórico do hábito</DialogTitle>
            <DialogDescription className="sr-only">Sequências, metas e marcações anteriores</DialogDescription>
            <DialogClose asChild><button aria-label="Fechar" className="grid size-11 place-items-center rounded-lg hover:bg-neutral-800"><X size={19} aria-hidden="true" /></button></DialogClose>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {selectedHabitId && <HabitAnalytics habitId={selectedHabitId} />}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
