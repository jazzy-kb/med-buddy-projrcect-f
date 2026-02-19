import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Flame, Trophy, TrendingUp, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { format, subDays, startOfWeek, addDays, getDay, subMonths, addMonths, isSameMonth } from 'date-fns';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const LEVEL_COLORS = [
    'bg-gray-100 border-gray-200',       // level 0 — no data
    'bg-red-200 border-red-300',          // level 1 — few taken (<50%)
    'bg-amber-200 border-amber-300',      // level 2 — some taken (≥50%)
    'bg-emerald-300 border-emerald-400',  // level 3 — most taken (≥75%)
    'bg-emerald-500 border-emerald-600',  // level 4 — all taken (100%)
];

const LEVEL_LABELS = [
    'No data',
    'Low (<50%)',
    'Partial (≥50%)',
    'Good (≥75%)',
    'Perfect (100%)',
];

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function MedicationHistory({ token }) {
    const [history, setHistory] = useState({});
    const [stats, setStats] = useState({ current_streak: 0, longest_streak: 0, adherence_rate: 0, total_days_tracked: 0 });
    const [loading, setLoading] = useState(true);
    const [tooltip, setTooltip] = useState(null);
    const [viewDate, setViewDate] = useState(new Date());

    const fetchHistory = useCallback(async () => {
        try {
            setLoading(true);
            const response = await axios.get(`${API}/tracker/history`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setHistory(response.data.history || {});
            setStats(response.data.stats || {});
        } catch (error) {
            console.error('Error fetching history:', error);
            toast.error('Error loading medication history');
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    // Build calendar grid for the current view (52 weeks ending at current week)
    const buildHeatmapGrid = () => {
        const today = new Date();
        const endDate = today;
        const startDate = subDays(startOfWeek(endDate), 7 * 51); // 52 weeks

        const weeks = [];
        let currentDate = startDate;

        while (currentDate <= endDate) {
            const week = [];
            for (let d = 0; d < 7; d++) {
                const dateStr = format(currentDate, 'yyyy-MM-dd');
                const dayData = history[dateStr] || { taken: 0, missed: 0, total: 0, level: 0 };
                week.push({
                    date: new Date(currentDate),
                    dateStr,
                    ...dayData,
                });
                currentDate = addDays(currentDate, 1);
            }
            weeks.push(week);
        }

        return weeks;
    };

    // Build month labels for the heatmap
    const buildMonthLabels = (weeks) => {
        const labels = [];
        let lastMonth = -1;

        weeks.forEach((week, weekIndex) => {
            const firstDay = week.find(d => d.date.getDate() <= 7);
            if (firstDay) {
                const month = firstDay.date.getMonth();
                if (month !== lastMonth) {
                    labels.push({ month: format(firstDay.date, 'MMM'), weekIndex });
                    lastMonth = month;
                }
            }
        });

        return labels;
    };

    const weeks = buildHeatmapGrid();
    const monthLabels = buildMonthLabels(weeks);

    const statCards = [
        {
            label: 'Current Streak',
            value: stats.current_streak,
            suffix: ' days',
            icon: Flame,
            color: 'text-orange-500',
            bg: 'bg-orange-50',
            borderColor: 'border-orange-200',
        },
        {
            label: 'Longest Streak',
            value: stats.longest_streak,
            suffix: ' days',
            icon: Trophy,
            color: 'text-amber-500',
            bg: 'bg-amber-50',
            borderColor: 'border-amber-200',
        },
        {
            label: 'Adherence Rate',
            value: stats.adherence_rate,
            suffix: '%',
            icon: TrendingUp,
            color: 'text-emerald-500',
            bg: 'bg-emerald-50',
            borderColor: 'border-emerald-200',
        },
        {
            label: 'Days Tracked',
            value: stats.total_days_tracked,
            suffix: '',
            icon: CalendarDays,
            color: 'text-blue-500',
            bg: 'bg-blue-50',
            borderColor: 'border-blue-200',
        },
    ];

    if (loading) {
        return (
            <div className="max-w-5xl mx-auto px-6 py-8">
                <div className="mb-8">
                    <h1 className="text-4xl md:text-5xl font-bold font-lexend mb-2">Medication History</h1>
                    <p className="text-xl text-muted">Loading your adherence data...</p>
                </div>
                <div className="flex items-center justify-center py-20">
                    <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto px-6 py-8">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-4xl md:text-5xl font-bold font-lexend mb-2">Medication History</h1>
                <p className="text-xl text-muted">Your medication adherence over the past year</p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                {statCards.map((stat) => {
                    const Icon = stat.icon;
                    return (
                        <div
                            key={stat.label}
                            className={`${stat.bg} border-2 ${stat.borderColor} rounded-2xl p-4 md:p-5 transition-transform hover:scale-[1.02]`}
                        >
                            <div className="flex items-center gap-2 mb-2">
                                <Icon className={`w-5 h-5 ${stat.color}`} />
                                <span className="text-sm font-medium text-muted truncate">{stat.label}</span>
                            </div>
                            <p className="text-2xl md:text-3xl font-bold font-lexend">
                                {stat.value}{stat.suffix}
                            </p>
                        </div>
                    );
                })}
            </div>

            {/* Heatmap Card */}
            <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6 mb-8 relative">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-semibold font-lexend">Adherence Calendar</h2>
                </div>

                {/* Heatmap Grid */}
                <div className="overflow-x-auto pb-2">
                    {/* Month labels */}
                    <div className="flex mb-1" style={{ paddingLeft: '36px' }}>
                        {monthLabels.map((ml, i) => (
                            <div
                                key={i}
                                className="text-xs text-muted font-medium"
                                style={{
                                    position: 'relative',
                                    left: `${ml.weekIndex * 16}px`,
                                    marginRight: i < monthLabels.length - 1
                                        ? `${((monthLabels[i + 1]?.weekIndex || 0) - ml.weekIndex) * 16 - 30}px`
                                        : 0,
                                    minWidth: '30px',
                                }}
                            >
                                {ml.month}
                            </div>
                        ))}
                    </div>

                    <div className="flex gap-0">
                        {/* Day labels */}
                        <div className="flex flex-col gap-[2px] mr-1 pt-0">
                            {DAY_LABELS.map((day, i) => (
                                <div
                                    key={day}
                                    className="text-xs text-muted font-medium flex items-center justify-end"
                                    style={{ height: '14px', width: '30px' }}
                                >
                                    {i % 2 === 1 ? day : ''}
                                </div>
                            ))}
                        </div>

                        {/* Weeks columns */}
                        <div className="flex gap-[2px]">
                            {weeks.map((week, weekIdx) => (
                                <div key={weekIdx} className="flex flex-col gap-[2px]">
                                    {week.map((day) => {
                                        const isToday = day.dateStr === format(new Date(), 'yyyy-MM-dd');
                                        const isFuture = day.date > new Date();
                                        return (
                                            <div
                                                key={day.dateStr}
                                                className={`w-[14px] h-[14px] rounded-[3px] border cursor-pointer transition-all duration-150
                          ${isFuture ? 'bg-transparent border-dashed border-gray-200' : LEVEL_COLORS[day.level]}
                          ${isToday ? 'ring-2 ring-primary ring-offset-1' : ''}
                          hover:ring-2 hover:ring-gray-400 hover:ring-offset-1
                        `}
                                                onMouseEnter={(e) => {
                                                    if (!isFuture) {
                                                        const rect = e.target.getBoundingClientRect();
                                                        setTooltip({
                                                            x: rect.left + rect.width / 2,
                                                            y: rect.top - 8,
                                                            date: format(day.date, 'EEE, MMM d, yyyy'),
                                                            taken: day.taken,
                                                            missed: day.missed,
                                                            total: day.total,
                                                            level: day.level,
                                                        });
                                                    }
                                                }}
                                                onMouseLeave={() => setTooltip(null)}
                                            />
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Legend */}
                <div className="flex items-center gap-3 mt-5 flex-wrap">
                    <span className="text-sm text-muted font-medium">Less</span>
                    {LEVEL_COLORS.map((color, i) => (
                        <div key={i} className="flex items-center gap-1">
                            <div className={`w-[14px] h-[14px] rounded-[3px] border ${color}`} />
                        </div>
                    ))}
                    <span className="text-sm text-muted font-medium">More</span>
                    <div className="hidden md:flex items-center gap-2 ml-4 text-sm text-muted">
                        <span>|</span>
                        {LEVEL_LABELS.map((label, i) => (
                            <span key={i} className="flex items-center gap-1">
                                <div className={`w-[10px] h-[10px] rounded-[2px] border ${LEVEL_COLORS[i]}`} />
                                {label}
                            </span>
                        ))}
                    </div>
                </div>

                {/* Tooltip */}
                {tooltip && (
                    <div
                        className="fixed z-50 pointer-events-none"
                        style={{
                            left: tooltip.x,
                            top: tooltip.y,
                            transform: 'translate(-50%, -100%)',
                        }}
                    >
                        <div className="bg-foreground text-white text-sm rounded-xl px-4 py-3 shadow-xl whitespace-nowrap">
                            <p className="font-semibold mb-1">{tooltip.date}</p>
                            {tooltip.total > 0 ? (
                                <>
                                    <p className="text-emerald-300">✓ {tooltip.taken} taken</p>
                                    {tooltip.missed > 0 && <p className="text-red-300">✗ {tooltip.missed} missed</p>}
                                    <p className="text-gray-300 text-xs mt-1">{LEVEL_LABELS[tooltip.level]}</p>
                                </>
                            ) : (
                                <p className="text-gray-400">No medications tracked</p>
                            )}
                            <div
                                className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-[6px] border-r-[6px] border-t-[6px] border-l-transparent border-r-transparent border-t-foreground"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Monthly Detail View */}
            <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-semibold font-lexend">Monthly View</h2>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setViewDate(subMonths(viewDate, 1))}
                            className="p-2 rounded-full hover:bg-gray-100 transition-colors"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <span className="text-lg font-semibold font-lexend min-w-[140px] text-center">
                            {format(viewDate, 'MMMM yyyy')}
                        </span>
                        <button
                            onClick={() => setViewDate(addMonths(viewDate, 1))}
                            className="p-2 rounded-full hover:bg-gray-100 transition-colors"
                        >
                            <ChevronRight className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Calendar Grid */}
                <div className="grid grid-cols-7 gap-1">
                    {/* Day headers */}
                    {DAY_LABELS.map((day) => (
                        <div key={day} className="text-center text-sm font-semibold text-muted py-2">
                            {day}
                        </div>
                    ))}

                    {/* Calendar cells */}
                    {(() => {
                        const firstOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
                        const startDay = getDay(firstOfMonth);
                        const daysInMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0).getDate();
                        const cells = [];

                        // Empty cells before first day
                        for (let i = 0; i < startDay; i++) {
                            cells.push(<div key={`empty-${i}`} />);
                        }

                        // Day cells
                        for (let day = 1; day <= daysInMonth; day++) {
                            const dateObj = new Date(viewDate.getFullYear(), viewDate.getMonth(), day);
                            const dateStr = format(dateObj, 'yyyy-MM-dd');
                            const dayData = history[dateStr] || { taken: 0, missed: 0, total: 0, level: 0 };
                            const isToday = dateStr === format(new Date(), 'yyyy-MM-dd');
                            const isFuture = dateObj > new Date();

                            cells.push(
                                <div
                                    key={dateStr}
                                    className={`relative aspect-square rounded-xl border-2 flex flex-col items-center justify-center transition-all
                    ${isFuture
                                            ? 'border-dashed border-gray-200 bg-transparent'
                                            : dayData.total > 0
                                                ? `${LEVEL_COLORS[dayData.level]}`
                                                : 'bg-gray-50 border-gray-200'
                                        }
                    ${isToday ? 'ring-2 ring-primary ring-offset-2' : ''}
                  `}
                                >
                                    <span className={`text-sm font-bold ${isFuture ? 'text-gray-300' : ''}`}>
                                        {day}
                                    </span>
                                    {!isFuture && dayData.total > 0 && (
                                        <span className="text-[10px] font-medium text-foreground/70">
                                            {dayData.taken}/{dayData.total}
                                        </span>
                                    )}
                                </div>
                            );
                        }

                        return cells;
                    })()}
                </div>
            </div>
        </div>
    );
}
