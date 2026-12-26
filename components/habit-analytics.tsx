"use client"

import { useEffect, useState } from "react"
import { dateKey as formatDateKey, getHabitColor } from "@/lib/habits"
import { createClient } from "@/lib/supabase/client"
import { Calendar, Trophy, Zap, Target } from "lucide-react"

type Habit = {
    id: string
    name: string
    color: string
}

export function HabitAnalytics({ habitId }: { habitId: string }) {
    const supabase = createClient()

    const [habit, setHabit] = useState<Habit | null>(null)
    const [completions, setCompletions] = useState<Set<string>>(new Set())
    const [loading, setLoading] = useState(true)
    const [stats, setStats] = useState({
        currentStreak: 0,
        longestStreak: 0,
        totalDays: 0,
        completionRate: 0,
    })
    const [insights, setInsights] = useState({
        last7Days: 0,
        last30Days: 0,
        activeWeeks: 0,
        bestWeekday: "—",
    })

    useEffect(() => {
        loadData()
    }, [habitId])

    const loadData = async () => {
        setLoading(true)
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return

        const [habitResponse, completionsResponse] = await Promise.all([
            supabase
                .from("habits")
                .select("*")
                .eq("id", habitId)
                .single(),
            supabase
                .from("habit_completions")
                .select("date")
                .eq("habit_id", habitId)
                .eq("user_id", user.id)
        ])

        setHabit(habitResponse.data)

        if (completionsResponse.data) {
            const dates = new Set(completionsResponse.data.map(c => c.date))
            setCompletions(dates)
            calculateStats(dates)
            calculateInsights(dates)
        } else {
            setCompletions(new Set())
            calculateStats(new Set())
            calculateInsights(new Set())
        }

        setLoading(false)
    }

    const calculateStats = (dates: Set<string>) => {
        const today = new Date()
        let current = 0
        let longest = 0
        let temp = 0

        // Check backwards for current streak
        let d = new Date(today)
        while (true) {
            const key = formatDateKey(d)
            if (dates.has(key)) {
                current++
                d.setDate(d.getDate() - 1)
            } else {
                if (d.toDateString() === today.toDateString()) {
                    d.setDate(d.getDate() - 1)
                    continue
                }
                break
            }
        }

        // Calculate Longest Streak
        const sortedDates = Array.from(dates).sort()
        if (sortedDates.length > 0) {
            temp = 1
            longest = 1
            for (let i = 1; i < sortedDates.length; i++) {
                const prev = new Date(sortedDates[i - 1])
                const curr = new Date(sortedDates[i])
                const diffTime = Math.abs(curr.getTime() - prev.getTime())
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

                if (diffDays === 1) {
                    temp++
                } else {
                    longest = Math.max(longest, temp)
                    temp = 1
                }
            }
            longest = Math.max(longest, temp)
        }

        setStats({
            currentStreak: current,
            longestStreak: longest,
            totalDays: dates.size,
            completionRate: Math.round((dates.size / 365) * 100)
        })
    }

    const calculateInsights = (dates: Set<string>) => {
        const today = new Date()
        const weekdayCounts = Array(7).fill(0)
        let last7Days = 0
        let last30Days = 0

        for (let i = 0; i < 7; i++) {
            const day = new Date(today)
            day.setDate(today.getDate() - i)
            const key = formatDateKey(day)
            if (dates.has(key)) last7Days++
        }

        for (let i = 0; i < 30; i++) {
            const day = new Date(today)
            day.setDate(today.getDate() - i)
            const key = formatDateKey(day)
            if (dates.has(key)) last30Days++
        }

        dates.forEach((date) => {
            const parsed = new Date(`${date}T00:00:00`)
            weekdayCounts[parsed.getDay()] += 1
        })

        const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
        const bestWeekdayIndex = weekdayCounts.findIndex(count => count === Math.max(...weekdayCounts))

        const weeksToCheck = 12
        let activeWeeks = 0
        for (let weekIndex = 0; weekIndex < weeksToCheck; weekIndex++) {
            const startOfWeek = new Date(today)
            startOfWeek.setDate(today.getDate() - today.getDay() - (weekIndex * 7))
            let weekHasCompletion = false
            for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
                const day = new Date(startOfWeek)
                day.setDate(startOfWeek.getDate() + dayOffset)
                const key = formatDateKey(day)
                if (dates.has(key)) {
                    weekHasCompletion = true
                    break
                }
            }
            if (weekHasCompletion) activeWeeks++
        }

        setInsights({
            last7Days,
            last30Days,
            activeWeeks,
            bestWeekday: weekdayCounts.every(count => count === 0) ? "—" : weekdayNames[bestWeekdayIndex],
        })
    }

    const generateWeeks = () => {
        const today = new Date()
        const endDate = new Date(today.getFullYear(), 11, 31)
        const startDate = new Date(today.getFullYear(), 0, 1)
        const startDay = startDate.getDay()
        const gridStart = new Date(startDate)
        gridStart.setDate(startDate.getDate() - startDay)

        const weeks = []
        let currentWeek = []
        let currentDate = new Date(gridStart)

        while (currentDate <= endDate || currentWeek.length > 0) {
            currentWeek.push(new Date(currentDate))
            if (currentWeek.length === 7) {
                weeks.push(currentWeek)
                currentWeek = []
            }
            currentDate.setDate(currentDate.getDate() + 1)
            if (weeks.length > 54) break
        }
        return weeks
    }

    const weeks = generateWeeks()
    const habitColor = getHabitColor(habit?.color ?? "")?.value ?? "#10b981"

    if (loading) {
        return (
            <div className="h-96 flex items-center justify-center text-neutral-500 font-medium">
                <span className="animate-pulse">Carregando histórico…</span>
            </div>
        )
    }

    return (
        <div className="text-white p-3 sm:p-6">
            <h2 className="mb-3 [overflow-wrap:anywhere] text-xl font-semibold sm:mb-6 sm:text-2xl" style={{ color: habitColor }}>
                {habit?.name}
            </h2>

            <div className="mb-2 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
                <StatCard label="Sequência atual" value={`${stats.currentStreak} dias`} icon={<Zap size={20} />} color={habitColor} />
                <StatCard label="Maior sequência" value={`${stats.longestStreak} dias`} icon={<Trophy size={20} />} />
                <StatCard label="Dias marcados" value={stats.totalDays} icon={<Calendar size={20} />} />
                <StatCard label="Conclusão" value={`${stats.completionRate}%`} icon={<Target size={20} />} />
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-4">
                <StatCard label="Últimos 7 dias" value={`${insights.last7Days}/7`} icon={<Zap size={18} />} color={habitColor} />
                <StatCard label="Últimos 30 dias" value={`${insights.last30Days}/30`} icon={<Target size={18} />} />
                <StatCard label="Melhor dia" value={insights.bestWeekday} icon={<Calendar size={18} />} />
                <StatCard label="Semanas ativas" value={`${insights.activeWeeks}/12`} icon={<Trophy size={18} />} />
            </div>

            <div className="mb-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">Visão do ano</h3>
                    <div className="flex gap-3 text-xs text-neutral-400 font-medium">
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 bg-neutral-900 border border-neutral-800 rounded-none"></div> Pendente
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 rounded-none" style={{ backgroundColor: habitColor }}></div> Feito
                        </div>
                    </div>
                </div>

                <div className="w-full overflow-x-auto pb-2 pt-6">
                    <div className="flex w-full min-w-[800px] md:min-w-0">
                        <div className="flex flex-1 w-full gap-[3px]">
                            {weeks.map((week, weekIndex) => {
                                const startsNewMonth = week.some(d => d.getDate() === 1)
                                const isFirstWeek = weekIndex === 0
                                return (
                                    <div key={weekIndex} className={`flex flex-col flex-1 gap-[3px] ${startsNewMonth && !isFirstWeek ? 'ml-6' : ''} relative`}>
                                        {startsNewMonth && (
                                            <div className="absolute -top-6 text-xs font-bold text-neutral-500 uppercase w-full text-center">
                                                {week.find(d => d.getDate() === 1 && d.getFullYear() === new Date().getFullYear())?.toLocaleString('default', { month: 'short' })}
                                            </div>
                                        )}
                                        {week.map((date) => {
                                            const dateKey = formatDateKey(date)
                                            const isCompleted = completions.has(dateKey)
                                            const isCurrentYear = date.getFullYear() === new Date().getFullYear()

                                            if (!isCurrentYear) return <div key={dateKey} className="w-full aspect-square invisible"></div>

                                            return (
                                                <div
                                                    key={dateKey}
                                                    className="w-full aspect-square rounded-none transition-all hover:opacity-80 relative group"
                                                    style={{
                                                        backgroundColor: isCompleted ? habitColor : '#171717',
                                                        border: isCompleted ? `1px solid ${habitColor}` : '1px solid #262626'
                                                    }}
                                                    title={date.toDateString()}
                                                />
                                            )
                                        })}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

function StatCard({ label, value, icon, color }: { label: string, value: string | number, icon: React.ReactNode, color?: string }) {
    return (
        <div className="flex min-h-[4.5rem] min-w-0 flex-col justify-between gap-1 rounded-lg border border-neutral-800 bg-card p-2.5 sm:p-4">
            <div className="flex items-start justify-between gap-1 text-neutral-400">
                <span className="text-xs font-medium leading-snug">{label}</span>
                <span aria-hidden="true" className="shrink-0 [&_svg]:size-3.5 sm:[&_svg]:size-5">{icon}</span>
            </div>
            <div className="break-words text-base font-semibold leading-tight tabular-nums sm:text-2xl" style={{ color: color || 'white' }}>
                {value}
            </div>
        </div>
    )
}
