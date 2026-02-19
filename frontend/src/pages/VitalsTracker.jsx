import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Heart, Droplet, Weight, Thermometer, Plus, Trash2, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

const VITALS_KEY = 'medbuddy_vitals';

const VITAL_TYPES = {
  bp: {
    label: 'Blood Pressure',
    icon: Heart,
    color: 'primary',
    unit: 'mmHg',
    fields: ['systolic', 'diastolic'],
    chartColor: 'hsl(10, 70%, 55%)',
    chartColor2: 'hsl(10, 70%, 75%)',
  },
  sugar: {
    label: 'Blood Sugar',
    icon: Droplet,
    color: 'secondary',
    unit: 'mg/dL',
    fields: ['level'],
    chartColor: 'hsl(150, 30%, 40%)',
  },
  weight: {
    label: 'Weight',
    icon: Weight,
    color: 'accent',
    unit: 'kg',
    fields: ['value'],
    chartColor: 'hsl(45, 90%, 50%)',
  },
  temperature: {
    label: 'Temperature',
    icon: Thermometer,
    color: 'destructive',
    unit: '\u00B0F',
    fields: ['value'],
    chartColor: 'hsl(0, 70%, 60%)',
  },
};

function getVitals() {
  try {
    return JSON.parse(localStorage.getItem(VITALS_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveVitals(vitals) {
  localStorage.setItem(VITALS_KEY, JSON.stringify(vitals));
}

function getTrend(entries) {
  if (entries.length < 2) return null;
  const last = entries[entries.length - 1];
  const prev = entries[entries.length - 2];
  const lastVal = last.systolic || last.level || last.value;
  const prevVal = prev.systolic || prev.level || prev.value;
  if (lastVal > prevVal) return 'up';
  if (lastVal < prevVal) return 'down';
  return 'same';
}

export default function VitalsTracker() {
  const [vitals, setVitals] = useState(getVitals());
  const [activeTab, setActiveTab] = useState('bp');
  const [formData, setFormData] = useState({});
  const [notes, setNotes] = useState('');

  useEffect(() => {
    saveVitals(vitals);
  }, [vitals]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const type = activeTab;
    const config = VITAL_TYPES[type];

    const entry = {
      id: Date.now().toString(),
      type,
      date: new Date().toISOString(),
      notes,
    };

    if (type === 'bp') {
      const sys = parseInt(formData.systolic);
      const dia = parseInt(formData.diastolic);
      if (!sys || !dia || sys < 50 || sys > 300 || dia < 30 || dia > 200) {
        toast.error('Please enter valid BP values');
        return;
      }
      entry.systolic = sys;
      entry.diastolic = dia;
    } else if (type === 'sugar') {
      const level = parseInt(formData.level);
      if (!level || level < 20 || level > 600) {
        toast.error('Please enter a valid blood sugar level');
        return;
      }
      entry.level = level;
    } else if (type === 'weight') {
      const value = parseFloat(formData.value);
      if (!value || value < 10 || value > 500) {
        toast.error('Please enter a valid weight');
        return;
      }
      entry.value = value;
    } else if (type === 'temperature') {
      const value = parseFloat(formData.value);
      if (!value || value < 90 || value > 110) {
        toast.error('Please enter a valid temperature (90-110\u00B0F)');
        return;
      }
      entry.value = value;
    }

    setVitals((prev) => [...prev, entry]);
    setFormData({});
    setNotes('');
    toast.success(`${config.label} logged successfully!`);
  };

  const handleDelete = (id) => {
    setVitals((prev) => prev.filter((v) => v.id !== id));
    toast.success('Entry deleted');
  };

  const getEntriesByType = (type) => {
    return vitals
      .filter((v) => v.type === type)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  };

  const getChartData = (type) => {
    return getEntriesByType(type).map((entry) => ({
      date: new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      ...(type === 'bp'
        ? { Systolic: entry.systolic, Diastolic: entry.diastolic }
        : { Value: entry.level || entry.value }),
    }));
  };

  const getLatest = (type) => {
    const entries = getEntriesByType(type);
    return entries.length > 0 ? entries[entries.length - 1] : null;
  };

  const formatValue = (entry) => {
    if (!entry) return '--';
    if (entry.type === 'bp') return `${entry.systolic}/${entry.diastolic}`;
    return entry.level || entry.value;
  };

  const renderTrendIcon = (type) => {
    const entries = getEntriesByType(type);
    const trend = getTrend(entries);
    if (trend === 'up') return <TrendingUp className="w-5 h-5 text-destructive" />;
    if (trend === 'down') return <TrendingDown className="w-5 h-5 text-secondary" />;
    if (trend === 'same') return <Minus className="w-5 h-5 text-muted" />;
    return null;
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <div className="mb-8">
        <h1 className="text-4xl md:text-5xl font-bold font-lexend mb-2">Vitals Tracker</h1>
        <p className="text-xl text-muted">Track your blood pressure, sugar, weight & temperature</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {Object.entries(VITAL_TYPES).map(([key, config]) => {
          const Icon = config.icon;
          const latest = getLatest(key);
          return (
            <div
              key={key}
              data-testid={`vitals-summary-${key}`}
              className={`bg-white border-2 border-border rounded-2xl shadow-sm p-4 text-center cursor-pointer transition-all ${
                activeTab === key ? 'border-primary shadow-md' : 'hover:border-primary/30'
              }`}
              onClick={() => setActiveTab(key)}
            >
              <div className={`w-12 h-12 rounded-full bg-${config.color}/10 flex items-center justify-center mx-auto mb-2`}>
                <Icon className={`w-6 h-6 text-${config.color}`} />
              </div>
              <p className="text-sm font-medium text-muted mb-1">{config.label}</p>
              <div className="flex items-center justify-center gap-2">
                <p className="text-2xl font-bold font-lexend">{formatValue(latest)}</p>
                {renderTrendIcon(key)}
              </div>
              <p className="text-xs text-muted">{config.unit}</p>
            </div>
          );
        })}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4 h-14 mb-6">
          {Object.entries(VITAL_TYPES).map(([key, config]) => (
            <TabsTrigger key={key} value={key} data-testid={`tab-${key}`} className="text-base">
              {config.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {Object.entries(VITAL_TYPES).map(([key, config]) => {
          const entries = getEntriesByType(key);
          const chartData = getChartData(key);

          return (
            <TabsContent key={key} value={key}>
              {/* Log Form */}
              <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6 mb-6">
                <h2 className="text-2xl font-semibold font-lexend mb-4">
                  Log {config.label}
                </h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {key === 'bp' ? (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-lg font-medium mb-2 block">Systolic (top)</Label>
                        <Input
                          data-testid="input-systolic"
                          type="number"
                          placeholder="e.g., 120"
                          value={formData.systolic || ''}
                          onChange={(e) => setFormData({ ...formData, systolic: e.target.value })}
                          className="h-14 text-lg"
                          required
                        />
                      </div>
                      <div>
                        <Label className="text-lg font-medium mb-2 block">Diastolic (bottom)</Label>
                        <Input
                          data-testid="input-diastolic"
                          type="number"
                          placeholder="e.g., 80"
                          value={formData.diastolic || ''}
                          onChange={(e) => setFormData({ ...formData, diastolic: e.target.value })}
                          className="h-14 text-lg"
                          required
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Label className="text-lg font-medium mb-2 block">
                        {key === 'sugar' ? 'Blood Sugar Level' : key === 'weight' ? 'Weight' : 'Temperature'} ({config.unit})
                      </Label>
                      <Input
                        data-testid={`input-${key}`}
                        type="number"
                        step={key === 'weight' || key === 'temperature' ? '0.1' : '1'}
                        placeholder={
                          key === 'sugar' ? 'e.g., 110' : key === 'weight' ? 'e.g., 70' : 'e.g., 98.6'
                        }
                        value={formData[config.fields[0]] || ''}
                        onChange={(e) => setFormData({ ...formData, [config.fields[0]]: e.target.value })}
                        className="h-14 text-lg"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <Label className="text-lg font-medium mb-2 block">Notes (Optional)</Label>
                    <Input
                      data-testid="input-vitals-notes"
                      placeholder="e.g., After breakfast, Before exercise"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="h-14 text-lg"
                    />
                  </div>

                  <Button
                    type="submit"
                    data-testid={`btn-log-${key}`}
                    className="w-full rounded-full font-bold text-lg h-14"
                  >
                    <Plus className="w-5 h-5 mr-2" />
                    Log {config.label}
                  </Button>
                </form>
              </div>

              {/* Chart */}
              {chartData.length >= 2 && (
                <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6 mb-6">
                  <h2 className="text-2xl font-semibold font-lexend mb-4">Trend</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 20%, 90%)" />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        {key === 'bp' ? (
                          <>
                            <Line type="monotone" dataKey="Systolic" stroke={config.chartColor} strokeWidth={2} dot={{ r: 4 }} />
                            <Line type="monotone" dataKey="Diastolic" stroke={config.chartColor2} strokeWidth={2} dot={{ r: 4 }} />
                          </>
                        ) : (
                          <Line type="monotone" dataKey="Value" stroke={config.chartColor} strokeWidth={2} dot={{ r: 4 }} />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* History */}
              <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-6">
                <h2 className="text-2xl font-semibold font-lexend mb-4">History</h2>
                {entries.length === 0 ? (
                  <div className="text-center py-8">
                    <config.icon className="w-16 h-16 text-muted mx-auto mb-3" />
                    <p className="text-lg text-muted">No {config.label.toLowerCase()} entries yet</p>
                    <p className="text-base text-muted mt-1">Start logging above to track trends</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {[...entries].reverse().map((entry) => (
                      <div
                        key={entry.id}
                        data-testid={`vitals-entry-${entry.id}`}
                        className="flex items-center justify-between p-4 bg-muted/5 border border-border rounded-xl"
                      >
                        <div className="flex items-center gap-4">
                          <div className={`w-10 h-10 rounded-full bg-${config.color}/10 flex items-center justify-center`}>
                            <config.icon className={`w-5 h-5 text-${config.color}`} />
                          </div>
                          <div>
                            <p className="text-lg font-semibold">
                              {formatValue(entry)} {config.unit}
                            </p>
                            <p className="text-sm text-muted">
                              {new Date(entry.date).toLocaleString('en-IN', {
                                day: '2-digit', month: 'short', year: 'numeric',
                                hour: '2-digit', minute: '2-digit',
                              })}
                            </p>
                            {entry.notes && (
                              <p className="text-sm text-muted italic mt-1">{entry.notes}</p>
                            )}
                          </div>
                        </div>
                        <button
                          data-testid={`btn-delete-vital-${entry.id}`}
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
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
