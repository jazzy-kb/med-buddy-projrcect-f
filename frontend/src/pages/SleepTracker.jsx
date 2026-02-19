import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Moon, Sun, Plus, Trash2, Star, Clock } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend,
} from 'recharts';

const SLEEP_KEY = 'medbuddy_sleep';

const QUALITY_OPTIONS = [
  { value: 1, label: 'Very Poor', emoji: '😫' },
  { value: 2, label: 'Poor', emoji: '😴' },
  { value: 3, label: 'Fair', emoji: '😐' },
  { value: 4, label: 'Good', emoji: '😊' },
  { value: 5, label: 'Excellent', emoji: '🌟' },
];

function getSleepData() {
  try {
    return JSON.parse(localStorage.getItem(SLEEP_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveSleepData(data) {
  localStorage.setItem(SLEEP_KEY, JSON.stringify(data));
}

export default function SleepTracker() {
  const [sleepEntries, setSleepEntries] = useState(getSleepData());
  const [bedtime, setBedtime] = useState('');
  const [wakeTime, setWakeTime] = useState('');
  const [quality, setQuality] = useState(3);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    saveSleepData(sleepEntries);
  }, [sleepEntries]);

  const calculateHours = (bed, wake) => {
    const [bedH, bedM] = bed.split(':').map(Number);
    const [wakeH, wakeM] = wake.split(':').map(Number);
    let bedMins = bedH * 60 + bedM;
    let wakeMins = wakeH * 60 + wakeM;
    if (wakeMins <= bedMins) wakeMins += 24 * 60;
    const diff = wakeMins - bedMins;
    return Math.round((diff / 60) * 10) / 10;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!bedtime || !wakeTime) {
      toast.error('Please enter both bedtime and wake time');
      return;
    }

    const hours = calculateHours(bedtime, wakeTime);
    if (hours <= 0 || hours > 24) {
      toast.error('Please enter valid sleep times');
      return;
    }

    const entry = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      bedtime,
      wakeTime,
      hours,
      quality,
      notes,
    };

    setSleepEntries((prev) => [...prev, entry]);
    setBedtime('');
    setWakeTime('');
    setQuality(3);
    setNotes('');
    toast.success(`Sleep logged: ${hours} hours`);
  };

  const handleDelete = (id) => {
    setSleepEntries((prev) => prev.filter((s) => s.id !== id));
    toast.success('Entry deleted');
  };

  const sorted = [...sleepEntries].sort((a, b) => new Date(a.date) - new Date(b.date));

  const chartData = sorted.map((entry) => ({
    date: new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    Hours: entry.hours,
    Quality: entry.quality,
  }));

  const avgHours = sorted.length > 0
    ? Math.round((sorted.reduce((sum, e) => sum + e.hours, 0) / sorted.length) * 10) / 10
    : 0;

  const avgQuality = sorted.length > 0
    ? Math.round((sorted.reduce((sum, e) => sum + e.quality, 0) / sorted.length) * 10) / 10
    : 0;

  const last7 = sorted.slice(-7);
  const avg7Hours = last7.length > 0
    ? Math.round((last7.reduce((sum, e) => sum + e.hours, 0) / last7.length) * 10) / 10
    : 0;

  const todayEntry = sleepEntries.find((e) => {
    const entryDate = new Date(e.date).toDateString();
    return entryDate === new Date().toDateString();
  });

  const getQualityEmoji = (q) => {
    const opt = QUALITY_OPTIONS.find((o) => o.value === q);
    return opt ? opt.emoji : '😐';
  };

  const getQualityLabel = (q) => {
    const opt = QUALITY_OPTIONS.find((o) => o.value === q);
    return opt ? opt.label : 'Fair';
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <div className="mb-8">
        <h1 className="text-4xl md:text-5xl font-bold font-lexend mb-2">Sleep Tracker</h1>
        <p className="text-xl text-muted">Track your sleep hours and quality</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-4 text-center" data-testid="sleep-today">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
            <Moon className="w-6 h-6 text-primary" />
          </div>
          <p className="text-sm font-medium text-muted mb-1">Today</p>
          <p className="text-2xl font-bold font-lexend">{todayEntry ? `${todayEntry.hours}h` : '--'}</p>
          <p className="text-xs text-muted">{todayEntry ? getQualityEmoji(todayEntry.quality) : ''}</p>
        </div>

        <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-4 text-center" data-testid="sleep-avg7">
          <div className="w-12 h-12 rounded-full bg-secondary/10 flex items-center justify-center mx-auto mb-2">
            <Clock className="w-6 h-6 text-secondary" />
          </div>
          <p className="text-sm font-medium text-muted mb-1">7-Day Avg</p>
          <p className="text-2xl font-bold font-lexend">{avg7Hours}h</p>
          <p className="text-xs text-muted">per night</p>
        </div>

        <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-4 text-center" data-testid="sleep-avg-all">
          <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-2">
            <Sun className="w-6 h-6 text-accent" />
          </div>
          <p className="text-sm font-medium text-muted mb-1">Overall Avg</p>
          <p className="text-2xl font-bold font-lexend">{avgHours}h</p>
          <p className="text-xs text-muted">per night</p>
        </div>

        <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-4 text-center" data-testid="sleep-quality">
          <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center mx-auto mb-2">
            <Star className="w-6 h-6 text-purple-600" />
          </div>
          <p className="text-sm font-medium text-muted mb-1">Avg Quality</p>
          <p className="text-2xl font-bold font-lexend">{avgQuality}/5</p>
          <p className="text-xs text-muted">{getQualityEmoji(Math.round(avgQuality))}</p>
        </div>
      </div>

      {/* Log Form */}
      <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6 mb-6">
        <h2 className="text-2xl font-semibold font-lexend mb-4">Log Sleep</h2>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-lg font-medium mb-2 block">Bedtime</Label>
              <Input
                data-testid="input-bedtime"
                type="time"
                value={bedtime}
                onChange={(e) => setBedtime(e.target.value)}
                className="h-14 text-lg"
                required
              />
            </div>
            <div>
              <Label className="text-lg font-medium mb-2 block">Wake Time</Label>
              <Input
                data-testid="input-waketime"
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="h-14 text-lg"
                required
              />
            </div>
          </div>

          <div>
            <Label className="text-lg font-medium mb-3 block">Sleep Quality</Label>
            <div className="flex gap-2 justify-between">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`btn-quality-${opt.value}`}
                  onClick={() => setQuality(opt.value)}
                  className={`flex-1 flex flex-col items-center gap-1 p-3 rounded-xl border-2 transition-all ${
                    quality === opt.value
                      ? 'border-primary bg-primary/10 shadow-sm'
                      : 'border-border hover:border-primary/30'
                  }`}
                >
                  <span className="text-2xl">{opt.emoji}</span>
                  <span className="text-xs font-medium">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label className="text-lg font-medium mb-2 block">Notes (Optional)</Label>
            <Input
              data-testid="input-sleep-notes"
              placeholder="e.g., Woke up once, Had dreams"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-14 text-lg"
            />
          </div>

          <Button
            type="submit"
            data-testid="btn-log-sleep"
            className="w-full rounded-full font-bold text-lg h-14"
          >
            <Plus className="w-5 h-5 mr-2" />
            Log Sleep
          </Button>
        </form>
      </div>

      {/* Charts */}
      {chartData.length >= 2 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6">
            <h2 className="text-xl font-semibold font-lexend mb-4">Hours Trend</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 20%, 90%)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} domain={[0, 12]} />
                  <Tooltip />
                  <Bar dataKey="Hours" fill="hsl(10, 70%, 55%)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6">
            <h2 className="text-xl font-semibold font-lexend mb-4">Quality Trend</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 20%, 90%)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} domain={[0, 5]} />
                  <Tooltip />
                  <Line type="monotone" dataKey="Quality" stroke="hsl(150, 30%, 40%)" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* History */}
      <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6">
        <h2 className="text-2xl font-semibold font-lexend mb-4">History</h2>
        {sorted.length === 0 ? (
          <div className="text-center py-8">
            <Moon className="w-16 h-16 text-muted mx-auto mb-3" />
            <p className="text-lg text-muted">No sleep entries yet</p>
            <p className="text-base text-muted mt-1">Start logging to see your sleep trends</p>
          </div>
        ) : (
          <div className="space-y-3">
            {[...sorted].reverse().map((entry) => (
              <div
                key={entry.id}
                data-testid={`sleep-entry-${entry.id}`}
                className="flex items-center justify-between p-4 bg-muted/5 border border-border rounded-xl"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                    <span className="text-xl">{getQualityEmoji(entry.quality)}</span>
                  </div>
                  <div>
                    <p className="text-lg font-semibold">
                      {entry.hours} hours
                      <span className="text-base text-muted ml-2">({getQualityLabel(entry.quality)})</span>
                    </p>
                    <p className="text-sm text-muted">
                      {entry.bedtime} → {entry.wakeTime} &middot;{' '}
                      {new Date(entry.date).toLocaleDateString('en-IN', {
                        day: '2-digit', month: 'short', year: 'numeric',
                      })}
                    </p>
                    {entry.notes && (
                      <p className="text-sm text-muted italic mt-1">{entry.notes}</p>
                    )}
                  </div>
                </div>
                <button
                  data-testid={`btn-delete-sleep-${entry.id}`}
                  onClick={() => handleDelete(entry.id)}
                  className="w-10 h-10 rounded-full hover:bg-destructive/20 flex items-center justify-center transition-colors"
                >
                  <Trash2 className="w-5 h-5 text-destructive" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
