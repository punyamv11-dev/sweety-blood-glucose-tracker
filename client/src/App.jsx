import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bot, CalendarDays,
  Check, ChevronDown, Clock3, Download, Droplets, FileText, Gauge, Heart,
  LogOut, MessageCircle, Plus, Settings2, ShieldCheck, Sparkles, Trash2, X,
} from 'lucide-react';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { parseReadingIntent, parseReminderIntent } from './assistant.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const SLOTS = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
const NAV = [
  { label: 'Overview', icon: Gauge },
  { label: 'Readings', icon: Droplets },
  { label: 'Reports', icon: CalendarDays },
  { label: 'AI companion', icon: MessageCircle },
  { label: 'Settings', icon: Settings2 },
];
const todayISO = () => new Date().toLocaleDateString('en-CA');
const shortDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fullDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const prettyDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

function App() {
  const [auth, setAuth] = useState(() => JSON.parse(localStorage.getItem('sweety-auth') || 'null'));
  const [readings, setReadings] = useState([]);
  const [history, setHistory] = useState([]);
  const [report, setReport] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [view, setView] = useState('Overview');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('sweety-theme') || 'sage');
  const [form, setForm] = useState({ date: todayISO(), slot: SLOTS[0], value: '' });
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', text: 'Hi! I can help you log a reading, set a daily reminder, list recent check-ins, or find your way around Sweety. I can’t interpret glucose values or give medical advice.' },
  ]);
  const [chatMode, setChatMode] = useState('preview');
  const [reminders, setReminders] = useState(() => JSON.parse(localStorage.getItem(`sweety-reminders-${auth?.user?.id || 'guest'}`) || '[]'));
  const [notificationStatus, setNotificationStatus] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'));

  const call = async (path, opts = {}) => {
    const response = await fetch(`${API}${path}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        ...opts.headers,
      },
    });
    const body = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(body?.error || 'Could not complete your request.');
    return body;
  };

  const load = async () => {
    if (!auth) return;
    const monthStart = `${date.slice(0, 7)}-01`;
    try {
      const [monthReadings, dailyReport, allReadings] = await Promise.all([
        call(`/readings?from=${monthStart}&to=${date}`),
        call(`/reports?date=${date}`),
        call('/readings'),
      ]);
      setReadings(monthReadings);
      setReport(dailyReport);
      setHistory(allReadings);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => { load(); }, [auth, date]);
  useEffect(() => {
    const key = `sweety-reminders-${auth?.user?.id || 'guest'}`;
    setReminders(JSON.parse(localStorage.getItem(key) || '[]'));
  }, [auth?.user?.id]);
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = todayISO();
      for (const reminder of reminders) {
        const marker = `sweety-reminder-fired-${auth?.user?.id}-${today}-${reminder.id}`;
        if (reminder.enabled && reminder.time === time && localStorage.getItem(marker) !== '1') {
          localStorage.setItem(marker, '1');
          const message = `Reminder: ${reminder.slot} check-in time.`;
          notify(message);
          if (Notification.permission === 'granted') new Notification('Sweety check-in', { body: message });
        }
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [reminders, auth?.user?.id]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('sweety-theme', theme);
  }, [theme]);
  useEffect(() => {
    if (!auth) return;
    call('/chat/status').then((status) => setChatMode(status.aiEnabled ? 'ai' : 'preview')).catch(() => setChatMode('preview'));
  }, [auth]);

  const notify = (message) => { setToast(message); setTimeout(() => setToast(''), 2800); };
  const saveReminders = (next) => {
    setReminders(next);
    localStorage.setItem(`sweety-reminders-${auth.user.id}`, JSON.stringify(next));
  };
  const enableNotifications = async () => {
    if (!('Notification' in window)) { setNotificationStatus('unsupported'); return; }
    const permission = await Notification.requestPermission();
    setNotificationStatus(permission);
    notify(permission === 'granted' ? 'Browser notifications enabled' : 'Browser notifications were not enabled');
  };
  const openAdd = () => {
    setEditing(null);
    setForm({ date, slot: SLOTS.find((slot) => !history.some((reading) => reading.date === date && reading.slot === slot)) || SLOTS[0], value: '' });
    setError('');
    setModal(true);
  };
  const openEdit = (reading) => {
    setEditing(reading);
    setForm({ date: reading.date, slot: reading.slot, value: String(reading.value) });
    setError('');
    setModal(true);
  };
  const submitReading = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await call(editing ? `/readings/${editing.id}` : '/readings', {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(form),
      });
      setModal(false);
      await load();
      notify(editing ? 'Reading updated' : 'Reading saved');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const remove = async (reading) => {
    if (!confirm('Delete this reading?')) return;
    try {
      await call(`/readings/${reading.id}`, { method: 'DELETE' });
      await load();
      notify('Reading deleted');
    } catch (e) { setError(e.message); }
  };
  const logout = () => {
    localStorage.removeItem('sweety-auth');
    setAuth(null);
    setReadings([]);
    setHistory([]);
  };
  const chart = useMemo(() => {
    const byDay = {};
    for (const reading of [...readings].reverse()) (byDay[reading.date] ??= []).push(reading.value);
    return Object.entries(byDay).map(([day, values]) => ({
      day: shortDate(day),
      value: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
      count: values.length,
    }));
  }, [readings]);

  if (!auth) return <Auth onLogin={(value) => { localStorage.setItem('sweety-auth', JSON.stringify(value)); setAuth(value); }} />;

  const firstName = auth.user.name.split(' ')[0];
  const titles = {
    Overview: ['A little check-in,', `${firstName}.`, 'A quick snapshot of today and this month.'],
    Readings: ['Your readings,', 'all in one place.', 'Filter your complete check-in history and make changes anytime.'],
    Reports: ['Your health,', 'in view.', 'Compare daily, month-to-date, and previous-month summaries.'],
    'AI companion': ['A helpful little', 'conversation.', 'Get help finding your way around Sweety.'],
    Settings: ['Make Sweety', 'feel like yours.', 'Manage your display and account preferences.'],
  };
  const [titleA, titleB, subtitle] = titles[view];

  return <div className={`shell theme-${theme}`}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Heart size={20} fill="currentColor" /></div><span>sweety<span className="brand-dot">.</span></span></div>
      <div className="side-label">YOUR SPACE</div>
      <nav>{NAV.map(({ label, icon: Icon }) => <button key={label} aria-label={label} className={`nav-item ${view === label ? 'selected' : ''}`} onClick={() => setView(label)}>
        <Icon size={18} /><span>{label}</span>{label === 'Readings' && <span className="nav-count">{history.length}</span>}
      </button>)}</nav>
      <div className="sidebar-bottom">
        <div className="wellness-card"><div className="wellness-icon"><Sparkles size={16} /></div><strong>One day at a time</strong><span>Small steps add up to feeling your best.</span><div className="wellness-art"><span>✳</span><span>✦</span><span>·</span></div></div>
        <button className="profile" onClick={logout} title="Sign out"><div className="avatar">{auth.user.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div><span className="profile-copy"><strong>{auth.user.name}</strong><small>Sign out</small></span><LogOut size={16} className="logout-icon" /></button>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><div className="breadcrumb">Your space <span>/</span> <strong>{view}</strong></div><div className="top-actions"><div className="today-pill"><span className="live-dot" /> All synced</div><div className="top-avatar">{firstName[0]}</div></div></header>
      <div className="content">
        <div className="greeting-row"><div><div className="eyebrow"><span className="sun">✳</span> {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</div><h1>{titleA}<br /><span>{titleB}</span></h1><p className="subtitle">{subtitle}</p></div><div className="greeting-illustration"><div className="orb orb-back" /><div className="orb orb-front"><Heart size={32} fill="currentColor" /></div><span className="spark spark-one">✦</span><span className="spark spark-two">✧</span></div></div>
        {error && <div className="page-error">{error}</div>}
        {view === 'Overview' && <OverviewPage date={date} setDate={setDate} report={report} chart={chart} openAdd={openAdd} openEdit={openEdit} remove={remove} setView={setView} />}
        {view === 'Readings' && <ReadingsPage readings={history} openAdd={openAdd} openEdit={openEdit} remove={remove} />}
        {view === 'Reports' && <ReportsPage date={date} setDate={setDate} report={report} chart={chart} openEdit={openEdit} />}
        {view === 'AI companion' && <ChatPage call={call} mode={chatMode} messages={chatMessages} setMessages={setChatMessages} history={history} onSaveReading={async (draft) => { const result = await call('/readings', { method: 'POST', body: JSON.stringify(draft) }); await load(); notify('Reading saved'); return result; }} onEditDraft={(draft) => { setEditing(null); setForm({ date: draft.date, slot: draft.slot, value: String(draft.value) }); setError(''); setModal(true); }} onSaveReminder={(reminder) => { saveReminders([...reminders, { ...reminder, id: crypto.randomUUID() }]); notify('Daily reminder saved'); }} />}
        {view === 'Settings' && <SettingsPage user={auth.user} theme={theme} setTheme={setTheme} logout={logout} reminders={reminders} setReminders={saveReminders} notificationStatus={notificationStatus} enableNotifications={enableNotifications} />}
        <footer className="footer-note"><Heart size={13} fill="currentColor" /> Made for the little wins, and every day in between.</footer>
      </div>
    </main>

    {modal && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setModal(false)}><form className="modal" noValidate onSubmit={submitReading}>
      <div className="modal-top"><div><span className="panel-kicker">YOUR CHECK-IN</span><h2>{editing ? 'Edit reading' : 'Add a reading'}</h2></div><button type="button" className="close-button" onClick={() => setModal(false)}><X size={19} /></button></div>
      <p className="modal-sub">A quick note for your future self.</p>
      <label>Date<input type="date" max={todayISO()} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
      <label>Time slot<select value={form.slot} onChange={(event) => setForm({ ...form, slot: event.target.value })}>{SLOTS.map((slot) => <option key={slot}>{slot}</option>)}</select></label>
      <label>Glucose value <span className="field-unit">mg/dl</span><input autoFocus type="number" min="40" max="600" step="1" placeholder="e.g. 110" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} /></label>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="button-quiet" onClick={() => setModal(false)}>Cancel</button><button disabled={busy} className="button-primary">{busy ? 'Saving…' : editing ? 'Save changes' : 'Save reading'} <ArrowRight size={16} /></button></div>
    </form></div>}
    {toast && <div className="toast"><span><Check size={15} /></span>{toast}</div>}
  </div>;
}

function OverviewPage({ date, setDate, report, chart, openAdd, openEdit, remove, setView }) {
  const stats = [
    ['Daily average', report?.daily?.average, 'mg/dl', 'avg'],
    ['Highest today', report?.daily?.highest, 'mg/dl', 'high'],
    ['Lowest today', report?.daily?.lowest, 'mg/dl', 'low'],
    ['Readings today', report?.daily?.count, 'of 4', 'count'],
  ];
  return <>
    <div className="date-toolbar"><div><CalendarDays size={16} /><input aria-label="Selected day" type="date" value={date} max={todayISO()} onChange={(event) => setDate(event.target.value)} /><ChevronDown size={14} /></div><button className="button-primary" onClick={openAdd}><Plus size={17} /> Add a reading</button></div>
    <section className="stats-grid">{stats.map(([label, value, unit, type]) => <div className={`stat-card stat-${type}`} key={label}><div className="stat-top"><span>{label}</span><span className="stat-icon">{type === 'high' ? <ArrowUpRight size={15} /> : type === 'low' ? <ArrowDownRight size={15} /> : type === 'count' ? <Droplets size={15} /> : <Activity size={15} />}</span></div><div className="stat-value">{value ?? '—'}<small>{value != null ? unit : ''}</small></div><div className="stat-caption">{type === 'count' ? `${Math.max(0, 4 - (value || 0))} spots left today` : value != null ? 'Based on today’s readings' : 'No readings just yet'}</div></div>)}</section>
    <div className="section-heading"><div><h2>Today at a glance</h2><p>{prettyDate(date)} · {report?.daily?.count || 0} of 4 check-ins</p></div><button className="text-button" onClick={() => setView('Readings')}>Open reading log <ArrowRight size={15} /></button></div>
    <section className="lower-grid"><ChartPanel chart={chart} /><div className="panel today-panel"><div className="panel-head"><div><span className="panel-kicker">{date === todayISO() ? 'TODAY' : 'SELECTED DAY'}</span><h3>{prettyDate(date)}</h3></div><button className="round-action" onClick={openAdd} aria-label="Add a reading"><Plus size={18} /></button></div><ReadingList readings={report?.daily?.readings || []} openEdit={openEdit} remove={remove} emptyText="No readings for this day" /><div className="daily-foot"><span><Check size={14} /> Your progress is saved privately</span><span>{report?.daily?.count || 0}/4</span></div></div></section>
  </>;
}

function ChartPanel({ chart }) {
  return <div className="panel chart-panel"><div className="panel-head"><div><span className="panel-kicker">THIS MONTH</span><h3>Your daily average</h3></div><div className="chart-legend"><span /> Daily average</div></div>{chart.length ? <><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}><defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#48ae91" stopOpacity={.22} /><stop offset="100%" stopColor="#48ae91" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#eeefe9" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#9b9e99' }} dy={9} /><YAxis domain={[60, 220]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#9b9e99' }} /><Tooltip contentStyle={{ border: '1px solid #e9ebe4', borderRadius: 12, fontSize: 12 }} formatter={(value) => [`${value} mg/dl`, 'Daily avg']} /><Area type="monotone" dataKey="value" stroke="#56a990" strokeWidth={2.5} fill="url(#wash)" activeDot={{ r: 5, fill: '#56a990', stroke: 'white', strokeWidth: 3 }} /></AreaChart></ResponsiveContainer></div><div className="chart-foot"><span><span className="mini-dot" /> {chart.length} days logged</span><span>Daily average, mg/dl</span></div></> : <div className="empty-chart"><div className="empty-icon"><Activity size={22} /></div><strong>Your chart will grow with you</strong><span>Add a few readings to see your monthly rhythm.</span></div>}</div>;
}

function ReadingList({ readings, openEdit, remove, emptyText }) {
  if (!readings.length) return <div className="empty-day"><div className="empty-day-icon"><Droplets size={20} /></div><strong>{emptyText}</strong><span>Whenever you’re ready, add your first check-in.</span></div>;
  return <div className="reading-list">{readings.map((reading) => <div className="reading-row" key={reading.id}><div className="slot-mark"><Clock3 size={16} /></div><div className="reading-info"><strong>{reading.slot}</strong><span>{reading.date === todayISO() ? 'Today' : fullDate(reading.date)}</span></div><div className="reading-number">{reading.value}<small> mg/dl</small></div><div className="reading-actions"><button title="Edit reading" onClick={() => openEdit(reading)}>Edit</button><button title="Delete reading" onClick={() => remove(reading)}><Trash2 size={15} /></button></div></div>)}</div>;
}

function ReadingsPage({ readings, openAdd, openEdit, remove }) {
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [slot, setSlot] = useState('All slots');
  const filtered = useMemo(() => readings.filter((reading) => reading.date.startsWith(month) && (slot === 'All slots' || reading.slot === slot)), [readings, month, slot]);
  const days = [...new Set(filtered.map((reading) => reading.date))].length;
  return <div className="page-stack">
    <div className="reading-page-toolbar panel"><div><span className="panel-kicker">YOUR HISTORY</span><h2>Check-in log</h2><p>Browse every saved reading and update a check-in when needed.</p></div><button className="button-primary" onClick={openAdd}><Plus size={16} /> Add a reading</button></div>
    <div className="filter-bar"><label>Month<input type="month" value={month} max={todayISO().slice(0, 7)} onChange={(event) => setMonth(event.target.value)} /></label><label>Time slot<select value={slot} onChange={(event) => setSlot(event.target.value)}><option>All slots</option>{SLOTS.map((item) => <option key={item}>{item}</option>)}</select></label><div className="filter-total"><strong>{filtered.length}</strong> readings <span>across {days} days</span></div></div>
    {filtered.length ? <div className="panel table-panel"><table className="data-table"><thead><tr><th>Date</th><th>Time slot</th><th>Glucose</th><th>Actions</th></tr></thead><tbody>{filtered.map((reading) => <tr key={reading.id}><td>{fullDate(reading.date)}</td><td><span className="table-slot"><Clock3 size={14} />{reading.slot}</span></td><td><strong>{reading.value}</strong> <span className="muted">mg/dl</span></td><td><div className="table-actions"><button onClick={() => openEdit(reading)}>Edit</button><button title="Delete reading" onClick={() => remove(reading)}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div> : <div className="panel page-empty"><div className="empty-day-icon"><FileText size={20} /></div><strong>No readings match these filters</strong><span>Choose another month or log a new reading.</span><button className="button-soft" onClick={openAdd}><Plus size={15} /> Add a reading</button></div>}
  </div>;
}

function ReportsPage({ date, setDate, report, chart, openEdit }) {
  const periods = [
    { title: 'Daily', summary: report?.daily, description: 'Selected date' },
    { title: 'Month to date', summary: report?.monthToDate, description: 'First of month through selected date' },
    { title: 'Previous month', summary: report?.monthly, description: 'Full previous calendar month' },
  ];
  const downloadCSV = () => {
    const rows = [['Date', 'Time slot', 'Glucose (mg/dl)'], ...(report?.daily?.readings || []).map((reading) => [reading.date, reading.slot, reading.value])];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `sweety-daily-${date}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  return <div className="page-stack">
    <div className="report-toolbar"><label>Report date<input aria-label="Report date" type="date" value={date} max={todayISO()} onChange={(event) => setDate(event.target.value)} /></label><button className="button-soft" onClick={downloadCSV}><Download size={15} /> Export daily CSV</button></div>
    <section className="report-grid report-grid-three">{periods.map(({ title, summary, description }) => <article className="report-card" key={title}><div className="panel-kicker">{title.toUpperCase()}</div><div className="report-range">{summary ? `${fullDate(summary.from)} – ${fullDate(summary.to)}` : '—'}</div><p>{description}</p><div className="report-metrics"><div><span>Average</span><strong>{summary?.average ?? '—'}<small>{summary?.average != null ? ' mg/dl' : ''}</small></strong></div><div><span>Highest</span><strong>{summary?.highest ?? '—'}</strong></div><div><span>Lowest</span><strong>{summary?.lowest ?? '—'}</strong></div><div><span>Readings</span><strong>{summary?.count ?? 0}</strong></div></div>{!summary?.count && <div className="report-empty">No readings in this range yet.</div>}</article>)}</section>
    <section className="report-detail-grid"><div className="panel report-chart"><div className="panel-head"><div><span className="panel-kicker">DAILY TREND</span><h3>Month-to-date averages</h3></div></div><ChartPanel chart={chart} /></div><div className="panel report-daily"><div className="panel-head"><div><span className="panel-kicker">DAILY DETAIL</span><h3>{prettyDate(date)}</h3></div><button className="button-soft" onClick={downloadCSV}><Download size={14} /> CSV</button></div>{report?.daily?.readings?.length ? <table className="data-table compact-table"><thead><tr><th>Slot</th><th>Value</th><th /></tr></thead><tbody>{report.daily.readings.map((reading) => <tr key={reading.id}><td>{reading.slot}</td><td><strong>{reading.value}</strong> mg/dl</td><td><button className="mini-edit" onClick={() => openEdit(reading)}>Edit</button></td></tr>)}</tbody></table> : <div className="report-empty">No readings for this date. Choose another day or add a check-in.</div>}</div></section>
  </div>;
}

function ChatPage({ call, mode, messages, setMessages, history, onSaveReading, onEditDraft, onSaveReminder }) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const suggestions = ['Log 110 morning fasting', 'Remind me after lunch at 1 pm', 'Summarize my recent readings'];
  const [busyDraft, setBusyDraft] = useState(null);
  const send = async (text = input) => {
    const message = text.trim();
    if (!message || sending) return;
    setInput(''); setError(''); setSending(true);
    setMessages((current) => [...current, { role: 'user', text: message }]);
    try {
      const reading = parseReadingIntent(message);
      if (reading) {
        setMessages((current) => [...current, { role: 'assistant', text: 'Please review this check-in before saving it. It will be added to your Sweety account only after you confirm.', draft: { kind: 'reading', ...reading } }]);
        return;
      }
      const reminder = parseReminderIntent(message);
      if (reminder) {
        setMessages((current) => [...current, { role: 'assistant', text: 'I can create this daily reminder. Save it below to add it to Settings.', draft: { kind: 'reminder', ...reminder } }]);
        return;
      }
      if (/\b(?:summari[sz]e|show|review)\b.*\b(?:my )?(?:readings|history|check-ins)\b/i.test(message)) {
        const recent = [...history].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
        const summary = recent.length ? `Your 5 most recent saved check-ins:\n${recent.map((item) => `${item.date} · ${item.slot}: ${item.value} mg/dl`).join('\n')}\n\nThis is a factual list, not a medical interpretation.` : 'You have no saved readings yet. You can log one here or add it from Readings.';
        setMessages((current) => [...current, { role: 'assistant', text: summary }]);
        return;
      }
      if (/\b(?:glucose|blood sugar|mg\s*\/\s*dl|insulin|dose|treatment|medical advice|diagnos)\b/i.test(message)) {
        setMessages((current) => [...current, { role: 'assistant', text: 'I can help record a value or list your saved readings, but I can’t interpret glucose values or give medical advice. Please contact your healthcare professional for health guidance.' }]);
        return;
      }
      const response = await call('/chat', { method: 'POST', body: JSON.stringify({ message }) });
      setMessages((current) => [...current, { role: 'assistant', text: response.reply }]);
    } catch (e) {
      setError(e.message);
      setMessages((current) => current.slice(0, -1));
      setInput(message);
    } finally { setSending(false); }
  };
  return <div className="chat-layout">
    <section className="panel chat-panel"><div className="chat-head"><div className="chat-bot-icon"><Bot size={21} /></div><div><strong>Sweety companion</strong><span><i className={mode === 'ai' ? 'status-ai' : ''} />{mode === 'ai' ? 'AI connected' : 'Preview mode · no AI key configured'}</span></div><Sparkles size={17} className="chat-spark" /></div>
      <div className="chat-messages">{messages.map((message, index) => <div className={`chat-message ${message.role}`} key={`${index}-${message.role}`}><div className="message-avatar">{message.role === 'assistant' ? <Bot size={15} /> : <span>{message.role === 'user' ? 'You' : ''}</span>}</div><div><div className="message-bubble">{message.text}</div>{message.draft?.kind === 'reading' && <div className="chat-draft"><strong>{message.draft.slot}</strong><span>{fullDate(message.draft.date)} · {message.draft.value} mg/dl</span><div><button className="button-quiet" onClick={() => onEditDraft(message.draft)}>Edit</button><button className="button-primary" disabled={busyDraft === index} onClick={async () => { setBusyDraft(index); try { await onSaveReading({ date: message.draft.date, slot: message.draft.slot, value: String(message.draft.value) }); setMessages((items) => items.map((item, i) => i === index ? { ...item, draft: null, text: `${item.text}\nSaved: ${message.draft.slot}, ${message.draft.value} mg/dl on ${message.draft.date}.` } : item)); } catch (e) { setError(e.message); } finally { setBusyDraft(null); } }}>Save reading</button></div></div>}{message.draft?.kind === 'reminder' && <div className="chat-draft"><strong>{message.draft.slot}</strong><span>Every day at {message.draft.time}</span><div><button className="button-primary" onClick={() => { onSaveReminder(message.draft); setMessages((items) => items.map((item, i) => i === index ? { ...item, draft: null, text: `${item.text}\nSaved daily reminder: ${message.draft.slot} at ${message.draft.time}.` } : item)); }}>Save reminder</button></div></div>}</div></div>)}{sending && <div className="chat-typing">Sweety is thinking…</div>}</div>
      {error && <div className="form-error">{error}</div>}
      <div className="chat-suggestions">{suggestions.map((item) => <button key={item} onClick={() => send(item)}>{item}</button>)}</div>
      <form className="chat-compose" onSubmit={(event) => { event.preventDefault(); send(); }}><input aria-label="Message Sweety" maxLength={1000} placeholder="Ask about using Sweety…" value={input} onChange={(event) => setInput(event.target.value)} /><button className="button-primary" disabled={sending || !input.trim()}>Send <ArrowRight size={15} /></button></form>
      <div className="chat-disclosure"><ShieldCheck size={14} /> Reading and reminder requests are handled in this browser and are not sent to the AI provider. General app questions in AI mode go to OpenAI. Sweety does not provide medical advice.</div>
    </section>
    <aside className="panel chat-aside"><div className="wellness-icon"><Sparkles size={17} /></div><span className="panel-kicker">WHAT I CAN HELP WITH</span><ul><li>Log: “Record 110 after breakfast”</li><li>Remind: “Remind me after lunch at 1 pm”</li><li>List recent saved check-ins</li></ul><div className="chat-boundary"><strong>Health guidance</strong><span>I can’t interpret results or recommend treatment. Contact your healthcare professional for medical advice.</span></div></aside>
  </div>;
}

function SettingsPage({ user, theme, setTheme, logout, reminders, setReminders, notificationStatus, enableNotifications }) {
  return <div className="settings-grid">
    <section className="panel settings-panel"><div className="settings-section-head"><div className="settings-symbol"><Heart size={18} /></div><div><span className="panel-kicker">ACCOUNT</span><h2>Your profile</h2></div></div><div className="settings-field"><span>Name</span><strong>{user.name}</strong></div><div className="settings-field"><span>Email</span><strong>{user.email}</strong></div><div className="settings-field"><span>Account type</span><strong>Personal tracker</strong></div></section>
    <section className="panel settings-panel"><div className="settings-section-head"><div className="settings-symbol theme-symbol"><Sparkles size={18} /></div><div><span className="panel-kicker">APPEARANCE</span><h2>Choose your mood</h2></div></div><p>Pick the color palette you like. This preference stays in this browser.</p><div className="theme-picker">{[['sage', 'Sage', '#5aa48b'], ['lavender', 'Lavender', '#9a85b7'], ['peach', 'Peach', '#d9957e']].map(([key, label, color]) => <button className={theme === key ? 'theme-choice active' : 'theme-choice'} key={key} onClick={() => setTheme(key)}><span style={{ background: color }} />{label}{theme === key && <Check size={14} />}</button>)}</div><div className="settings-field"><span>Measurement unit</span><strong>mg/dl</strong></div><div className="settings-field"><span>Daily check-in slots</span><strong>4 fixed slots</strong></div></section>
    <section className="panel settings-panel settings-reminders"><div className="settings-section-head"><div className="settings-symbol"><Clock3 size={18} /></div><div><span className="panel-kicker">CHECK-IN ROUTINE</span><h2>Daily reminders</h2></div></div><p>Reminders run while Sweety is open in this browser. They are saved on this device.</p><div className="reminder-list">{reminders.map((reminder) => <div className="reminder-row" key={reminder.id}><label><input type="checkbox" checked={reminder.enabled} onChange={(event) => setReminders(reminders.map((item) => item.id === reminder.id ? { ...item, enabled: event.target.checked } : item))} />{reminder.slot}</label><input aria-label={`${reminder.slot} reminder time`} type="time" value={reminder.time} onChange={(event) => setReminders(reminders.map((item) => item.id === reminder.id ? { ...item, time: event.target.value } : item))} /><button className="mini-edit" onClick={() => setReminders(reminders.filter((item) => item.id !== reminder.id))}>Remove</button></div>)}</div><div className="reminder-controls"><button className="button-soft" onClick={() => setReminders([...reminders, { id: crypto.randomUUID(), slot: SLOTS.find((slot) => !reminders.some((item) => item.slot === slot)) || SLOTS[0], time: '08:00', enabled: true }])} disabled={reminders.length >= 4}><Plus size={14} /> Add reminder</button><button className="button-soft" onClick={enableNotifications}>Enable browser notifications</button></div><p className="notification-status">{notificationStatus === 'granted' ? 'Browser notifications are enabled.' : notificationStatus === 'denied' ? 'Notifications are blocked in browser settings; in-app reminders still appear.' : notificationStatus === 'unsupported' ? 'This browser does not support notifications; in-app reminders still appear.' : 'Optional: enable browser notifications for reminders.'}</p></section>
    <section className="panel settings-panel settings-privacy"><div className="settings-section-head"><div className="settings-symbol"><ShieldCheck size={18} /></div><div><span className="panel-kicker">PRIVACY</span><h2>Your data, your account</h2></div></div><p>Readings are tied to your account. Only send chat messages you’re comfortable sharing with the configured AI provider.</p><button className="button-quiet signout-button" onClick={logout}><LogOut size={15} /> Sign out</button></section>
  </div>;
}

function Auth({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const response = await fetch(`${API}/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onLogin(data);
    } catch (e) { setError(e.message === 'Failed to fetch' ? 'Can’t reach Sweety right now. Check that the API is running.' : e.message); }
    finally { setBusy(false); }
  };
  return <div className="auth-page"><div className="auth-decoration decor-one" /><div className="auth-decoration decor-two" /><div className="auth-card"><div className="brand auth-brand"><div className="brand-icon"><Heart size={20} fill="currentColor" /></div><span>sweety<span className="brand-dot">.</span></span></div><div className="auth-illustration"><div className="auth-heart"><Heart size={35} fill="currentColor" /></div><span className="auth-spark s1">✦</span><span className="auth-spark s2">✧</span></div><span className="panel-kicker">A GENTLER WAY TO KEEP TRACK</span><h1>{mode === 'login' ? 'Welcome back.' : 'Let’s get started.'}</h1><p className="auth-sub">{mode === 'login' ? 'Your little health companion is right here.' : 'Create your personal space, one step at a time.'}</p><form onSubmit={submit}>{mode === 'register' && <label>Your name<input required autoComplete="name" placeholder="e.g. Avery Morgan" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>}<label>Email address<input type="email" required autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Password<input type="password" required minLength="8" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>{error && <div className="form-error">{error}</div>}<button className="button-primary auth-submit" disabled={busy}>{busy ? 'Just a moment…' : mode === 'login' ? 'Log in to Sweety' : 'Create my account'}<ArrowRight size={17} /></button></form><div className="auth-switch">{mode === 'login' ? <>New to Sweety? <button onClick={() => { setError(''); setMode('register'); }}>Create an account</button></> : <>Already have an account? <button onClick={() => { setError(''); setMode('login'); }}>Log in</button></>}</div><div className="auth-privacy"><Heart size={13} /> Your health notes stay yours.</div></div><span className="auth-bottom">A little more in tune, every day <span>✳</span></span></div>;
}

export default App;
