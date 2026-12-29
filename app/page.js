'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, BadgeEuro, CalendarDays, CarFront, Trash2,
  Check, ChevronDown, CircleHelp, ClipboardList, CreditCard, LayoutDashboard,
  LogOut, Menu, Plus, Receipt, Search, Settings, Users, Wallet, Wrench, X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const money = (value) => new Intl.NumberFormat('sq-AL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(Number(value || 0));
const dateLabel = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('sq-AL') : '—';
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const bookingTimestamp = (date, time = '10:00') => new Date(date + 'T' + (time || '10:00') + ':00').getTime();
const rentalDaysForDates = (booking) => { const hours = (bookingTimestamp(booking.return_date, booking.return_time) - bookingTimestamp(booking.pickup_date, booking.pickup_time)) / 3600000; return Number.isFinite(hours) && hours > 0 ? Math.ceil(hours / 24) : 1; };
const bookingStatusForDates = (booking, now = Date.now()) => now < bookingTimestamp(booking.pickup_date, booking.pickup_time) ? 'reserved' : now < bookingTimestamp(booking.return_date, booking.return_time) ? 'active' : 'completed';
const nav = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'vehicles', label: 'Makinat', icon: CarFront },
  { id: 'bookings', label: 'Rezervimet', icon: CalendarDays },
  { id: 'customers', label: 'Klientët', icon: Users },
  { id: 'payments', label: 'Pagesat', icon: CreditCard },
  { id: 'expenses', label: 'Shpenzimet', icon: Receipt },
  { id: 'reports', label: 'Raportet', icon: ClipboardList },
];
const emptyForm = { vehicle_id: '', customer_id: '', pickup_date: today(), pickup_time: '10:00', return_date: '', return_time: '10:00', pricing_type: 'daily', daily_rate: '', total_price: '', status: 'automatic', notes: '' };

export default function Home() {
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [active, setActive] = useState('dashboard');
  const [data, setData] = useState({ vehicles: [], customers: [], bookings: [], expenses: [], payments: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [vehicleForm, setVehicleForm] = useState({ brand: '', model: '', year: '', plate: '', status: 'active' });
  const [customerForm, setCustomerForm] = useState({ full_name: '', phone: '', email: '' });
  const [bookingForm, setBookingForm] = useState(emptyForm);
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickCustomerForm, setQuickCustomerForm] = useState({ full_name: '', phone: '', email: '' });
  const [expenseForm, setExpenseForm] = useState({ vehicle_id: '', category: 'Servis', description: '', amount: '', expense_date: today() });
  const [paymentForm, setPaymentForm] = useState({ booking_id: '', amount: '', payment_method: 'Cash', payment_date: today(), notes: '' });

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setError('');
    const tables = ['vehicles', 'customers', 'bookings', 'expenses', 'payments'];
    const results = await Promise.all(tables.map((table) => supabase.from(table).select('*').order('created_at', { ascending: false }).limit(500)));
    const failed = results.find((r) => r.error);
    if (failed) setError(failed.error.message);
    else setData(Object.fromEntries(tables.map((table, i) => [table, results[i].data || []])));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) { setBooting(false); return; }
    supabase.auth.getSession().then(({ data: { session: current } }) => { setSession(current); setBooting(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadData(); }, [session, loadData]);

  // Keep non-overridden booking statuses aligned with the rental date range.
  useEffect(() => {
    if (!session || !data.bookings.length) return;
    const updates = data.bookings.filter(b => !b.status_manual_override && b.status !== 'cancelled')
      .map(b => ({ id: b.id, status: bookingStatusForDates(b) }))
      .filter(item => data.bookings.find(b => b.id === item.id)?.status !== item.status);
    if (!updates.length) return;
    let cancelled = false;
    Promise.all(updates.map(item => supabase.from('bookings').update({ status: item.status }).eq('id', item.id)))
      .then(results => {
        if (cancelled) return;
        const failed = results.find(result => result.error);
        if (failed) setError(failed.error.message);
        else loadData();
      });
    return () => { cancelled = true; };
  }, [session, data.bookings, loadData]);

  const totals = useMemo(() => {
    const income = data.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const expenses = data.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const activeBookings = data.bookings.filter((b) => ['reserved', 'active'].includes(b.status));
    const occupiedIds = new Set(activeBookings.map((b) => b.vehicle_id));
    return { income, expenses, profit: income - expenses, activeBookings: activeBookings.length, occupied: occupiedIds.size, available: data.vehicles.filter((v) => v.status === 'active').length - occupiedIds.size };
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return null;
    return q;
  }, [search]);

  async function signIn(e) {
    e.preventDefault(); setLoginError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) setLoginError(err.message);
  }
  async function signOut() { await supabase.auth.signOut(); setSession(null); }
  function flash(message) { setNotice(message); setTimeout(() => setNotice(''), 3200); }
  function openModal(name, record = null) {
    setModal(name); setError(''); setEditingId(record?.id || null);
    if (name === 'vehicle' && record) setVehicleForm({ brand: record.brand || '', model: record.model || '', year: record.year || '', plate: record.plate || '', status: record.status || 'active' });
    if (name === 'customer' && record) setCustomerForm({ full_name: record.full_name || '', phone: record.phone || '', email: record.email || '' });
  }
  function closeModal() { setModal(''); setEditingId(null); }

  async function saveVehicle(e) {
    e.preventDefault(); setSaving(true); setError('');
    const payload = { ...vehicleForm, year: vehicleForm.year ? Number(vehicleForm.year) : null };
    const query = editingId ? supabase.from('vehicles').update(payload).eq('id', editingId) : supabase.from('vehicles').insert(payload);
    const { error: err } = await query;
    setSaving(false);
    if (err) { setError(err.message); return; }
    setVehicleForm({ brand: '', model: '', year: '', plate: '', status: 'active' }); closeModal(); await loadData(); flash(editingId ? 'Të dhënat e makinës u përditësuan.' : 'Makina u regjistrua me sukses.');
  }
  async function saveCustomer(e) {
    e.preventDefault(); setSaving(true); setError('');
    const query = editingId ? supabase.from('customers').update(customerForm).eq('id', editingId) : supabase.from('customers').insert(customerForm);
    const { error: err } = await query;
    setSaving(false);
    if (err) { setError(err.message); return; }
    setCustomerForm({ full_name: '', phone: '', email: '' }); closeModal(); await loadData(); flash(editingId ? 'Të dhënat e klientit u përditësuan.' : 'Klienti u shtua me sukses.');
  }
  async function saveBooking(e) {
    e.preventDefault(); setError('');
    const rentalDays = rentalDaysForDates(bookingForm);
    if (bookingTimestamp(bookingForm.return_date, bookingForm.return_time) <= bookingTimestamp(bookingForm.pickup_date, bookingForm.pickup_time)) { setError('Data dhe ora e kthimit duhet të jenë pas datës dhe orës së marrjes.'); return; }
    if (!Number.isFinite(Number(bookingForm.total_price)) || Number(bookingForm.total_price) <= 0) { setError('Vendos një çmim total më të madh se zero.'); return; }
    if (bookingForm.pricing_type === 'daily' && (!bookingForm.daily_rate || Number(bookingForm.daily_rate) <= 0)) { setError('Vendos çmimin ditor të rezervimit.'); return; }
    setSaving(true);
    let customerId = bookingForm.customer_id;
    if (!customerId && showQuickCustomer) {
      if (!quickCustomerForm.full_name.trim() || !quickCustomerForm.phone.trim()) { setSaving(false); setError('Plotëso emrin dhe telefonin e klientit të ri.'); return; }
      const { data: newCustomer, error: customerError } = await supabase.from('customers').insert({ full_name: quickCustomerForm.full_name.trim(), phone: quickCustomerForm.phone.trim(), email: quickCustomerForm.email.trim() || null }).select('id').single();
      if (customerError) { setSaving(false); setError(customerError.message); return; }
      customerId = newCustomer.id;
    }
    if (!customerId) { setSaving(false); setError('Zgjidh një klient ose shto klient të ri.'); return; }
    const payload = {
      vehicle_id: bookingForm.vehicle_id,
      customer_id: customerId,
      pickup_date: bookingForm.pickup_date,
      pickup_time: bookingForm.pickup_time,
      return_date: bookingForm.return_date,
      return_time: bookingForm.return_time,
      daily_rate: bookingForm.pricing_type === 'daily' ? Number(bookingForm.daily_rate) : null,
      rental_days: rentalDays,
      pricing_type: bookingForm.pricing_type,
      total_price: Number(bookingForm.total_price),
      status: bookingForm.status === 'automatic' ? bookingStatusForDates(bookingForm) : bookingForm.status,
      status_manual_override: bookingForm.status !== 'automatic',
      notes: bookingForm.notes || null,
    };
    const { error: err } = await supabase.from('bookings').insert(payload);
    setSaving(false);
    if (err) { setError(err.message.includes('bookings_vehicle_dates_no_overlap') || err.code === '23P01' ? 'Kjo makinë është e rezervuar në këtë periudhë.' : err.message); return; }
    setBookingForm(emptyForm); setShowQuickCustomer(false); setQuickCustomerForm({ full_name: '', phone: '', email: '' }); closeModal(); await loadData(); flash('Rezervimi u krijua me sukses.');
  }
  async function saveExpense(e) {
    e.preventDefault(); setSaving(true); setError('');
    const payload = { ...expenseForm, amount: Number(expenseForm.amount), vehicle_id: expenseForm.vehicle_id || null };
    const { error: err } = await supabase.from('expenses').insert(payload);
    setSaving(false);
    if (err) { setError(err.message); return; }
    setExpenseForm({ vehicle_id: '', category: 'Servis', description: '', amount: '', expense_date: today() }); closeModal(); await loadData(); flash('Shpenzimi u regjistrua.');
  }
  async function savePayment(e) {
    e.preventDefault(); setError('');
    const booking = data.bookings.find(b => b.id === paymentForm.booking_id);
    if (!booking) { setError('Zgjidh një rezervim.'); return; }
    const alreadyPaid = data.payments.filter(p => p.booking_id === booking.id).reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remaining = Math.max(0, Number(booking.total_price || 0) - alreadyPaid);
    const amount = Number(paymentForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setError('Vendos një shumë pagese më të madhe se zero.'); return; }
    if (amount > remaining + 0.005) { setError(`Pagesa tejkalon detyrimin. Mbetur për pagesë: ${money(remaining)}.`); return; }
    setSaving(true);
    const { error: err } = await supabase.from('payments').insert({ ...paymentForm, amount });
    setSaving(false);
    if (err) { setError(err.message); return; }
    setPaymentForm({ booking_id: '', amount: '', payment_method: 'Cash', payment_date: today(), notes: '' }); closeModal(); await loadData(); flash('Pagesa u regjistrua.');
  }
  async function setBookingStatus(id, status) {
    const booking = data.bookings.find(b => b.id === id);
    const payload = status === 'automatic'
      ? { status: bookingStatusForDates(booking), status_manual_override: false }
      : { status, status_manual_override: true };
    const { error: err } = await supabase.from('bookings').update(payload).eq('id', id);
    if (err) { setError(err.message); return; }
    await loadData(); flash('Statusi i rezervimit u përditësua.');
  }
  async function setVehicleStatus(id, status) {
    const { error: err } = await supabase.from('vehicles').update({ status }).eq('id', id);
    if (err) { setError(err.message); return; }
    await loadData(); flash('Statusi i makinës u përditësua.');
  }
  async function deleteRecord(table, id, label) {
    if (!window.confirm(`Je i sigurt që dëshiron të fshish ${label}? Ky veprim nuk mund të zhbëhet.`)) return;
    setError('');
    const { error: err } = await supabase.from(table).delete().eq('id', id);
    if (err) {
      if (err.code === '23503') {
        const related = table === 'vehicles' ? 'makina ka rezervime të lidhura' : table === 'customers' ? 'klienti ka rezervime të lidhura' : table === 'bookings' ? 'rezervimi ka pagesa të lidhura. Fshiji pagesat veçmas fillimisht' : 'ka të dhëna të lidhura';
        setError(`Nuk mund të fshihet: ${related}.`);
      } else setError(err.message);
      return;
    }
    await loadData();
    flash(`${label} u fshi me sukses.`);
  }

  if (booting) return <main className="center-screen"><div className="loader"/>Po ngarkohet YoRent...</main>;
  if (!isSupabaseConfigured) return <SetupScreen />;
  if (!session) return <LoginScreen email={email} setEmail={setEmail} password={password} setPassword={setPassword} onSubmit={signIn} error={loginError} />;

  const activeNav = nav.find((n) => n.id === active) || nav[0];
  const actionLabel = ({ vehicles: 'Shto makinë', bookings: 'Rezervim i ri', customers: 'Shto klient', payments: 'Regjistro pagesë', expenses: 'Shto shpenzim' })[active] || 'Veprim i ri';
  const openAction = () => openModal(({ vehicles: 'vehicle', bookings: 'booking', customers: 'customer', payments: 'payment', expenses: 'expense' })[active] || 'booking');

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><CarFront size={22}/></div><div><strong>YoRent</strong><span>MANAGER</span></div></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>{nav.map((item) => <button key={item.id} className={`nav-item ${active === item.id ? 'selected' : ''}`} onClick={() => { setActive(item.id); setSearch(''); }}><item.icon size={18}/><span>{item.label}</span>{item.id === 'bookings' && totals.activeBookings > 0 && <small>{totals.activeBookings}</small>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="profile"><div className="avatar">{(session.user.email || 'Y').slice(0,1).toUpperCase()}</div><div className="profile-info"><strong>Administratori</strong><span>{session.user.email}</span></div><button className="icon-btn" title="Dil" onClick={signOut}><LogOut size={17}/></button></div></div>
      </aside>
      <section className="main-area">
        <header className="topbar"><div className="breadcrumb"><span>YoRent</span><span className="slash">/</span><strong>{activeNav.label}</strong></div><div className="top-actions"><span className="today-pill"><CalendarDays size={15}/>{new Date().toLocaleDateString('sq-AL', { day: '2-digit', month: 'short', year: 'numeric' })}</span><button className="icon-btn help-btn" title="Ndihmë"><CircleHelp size={18}/></button></div></header>
        <div className="page-content">
          <div className="page-heading"><div><div className="eyebrow">PËRMBLEDHJE E BIZNESIT</div><h1>{activeNav.label}</h1><p>Menaxho flotën, rezervimet dhe financat e YoRent në një vend.</p></div>{active !== 'dashboard' && active !== 'reports' && <button className="primary-btn" onClick={openAction}><Plus size={17}/>{actionLabel}</button>}</div>
          {error && <div className="alert error-alert"><span>{error}</span><button onClick={() => setError('')}><X size={16}/></button></div>}
          {notice && <div className="toast"><Check size={17}/>{notice}</div>}
          {loading && <div className="loading-line">Duke rifreskuar të dhënat...</div>}
          {active === 'dashboard' && <Dashboard data={data} totals={totals} setActive={setActive} />}
          {active === 'vehicles' && <Vehicles data={data} search={search} setSearch={setSearch} onStatus={setVehicleStatus} onEdit={record => openModal('vehicle', record)} onDelete={(id) => deleteRecord('vehicles', id, 'makinën')} />}
          {active === 'bookings' && <Bookings data={data} search={search} setSearch={setSearch} onStatus={setBookingStatus} onDelete={(id) => deleteRecord('bookings', id, 'rezervimin')} />}
          {active === 'customers' && <Customers data={data} search={search} setSearch={setSearch} onEdit={record => openModal('customer', record)} onDelete={(id) => deleteRecord('customers', id, 'klientin')} />}
          {active === 'payments' && <Payments data={data} search={search} setSearch={setSearch} onDelete={(id) => deleteRecord('payments', id, 'pagesën')} />}
          {active === 'expenses' && <Expenses data={data} search={search} setSearch={setSearch} />}
          {active === 'reports' && <Reports data={data} />}
          <footer className="footer">YoRent Manager <span>•</span> Panel administrimi <span>•</span> {new Date().getFullYear()}</footer>
        </div>
      </section>
      {modal && <Modal title={{ vehicle: editingId ? 'Modifiko makinën' : 'Regjistro makinë', booking: 'Krijo rezervim', customer: editingId ? 'Modifiko klientin' : 'Regjistro klient', payment: 'Regjistro pagesë', expense: 'Regjistro shpenzim' }[modal]} onClose={closeModal}>
        {modal === 'vehicle' && <form onSubmit={saveVehicle} className="form-grid"><Field label="Marka" required><input value={vehicleForm.brand} onChange={e => setVehicleForm({ ...vehicleForm, brand: e.target.value })} placeholder="Volkswagen" required/></Field><Field label="Modeli" required><input value={vehicleForm.model} onChange={e => setVehicleForm({ ...vehicleForm, model: e.target.value })} placeholder="Passat" required/></Field><Field label="Viti"><input type="number" value={vehicleForm.year} onChange={e => setVehicleForm({ ...vehicleForm, year: e.target.value })} placeholder="2018"/></Field><Field label="Targa" required><input value={vehicleForm.plate} onChange={e => setVehicleForm({ ...vehicleForm, plate: e.target.value.toUpperCase() })} placeholder="AB 123 CD" required/></Field><Field label="Statusi"><select value={vehicleForm.status} onChange={e => setVehicleForm({ ...vehicleForm, status: e.target.value })}><option value="active">Aktive</option><option value="maintenance">Në servis</option><option value="inactive">Joaktive</option></select></Field><FormError error={error}/><FormActions onCancel={closeModal} saving={saving}/></form>}
        {modal === 'customer' && <form onSubmit={saveCustomer} className="form-grid"><Field label="Emri dhe mbiemri" required><input value={customerForm.full_name} onChange={e => setCustomerForm({ ...customerForm, full_name: e.target.value })} required placeholder="Emri i klientit"/></Field><Field label="Telefoni" required><input value={customerForm.phone} onChange={e => setCustomerForm({ ...customerForm, phone: e.target.value })} required placeholder="+355..."/></Field><Field label="Email"><input type="email" value={customerForm.email} onChange={e => setCustomerForm({ ...customerForm, email: e.target.value })} placeholder="email@example.com"/></Field><FormError error={error}/><FormActions onCancel={closeModal} saving={saving}/></form>}
        {modal === 'booking' && <form onSubmit={saveBooking} className="form-grid">
          <Field label="Makina" required><select value={bookingForm.vehicle_id} onChange={e => setBookingForm({ ...bookingForm, vehicle_id: e.target.value })} required><option value="">Zgjidh makinën</option>{data.vehicles.filter(v => v.status === 'active').map(v => <option key={v.id} value={v.id}>{v.brand} {v.model} · {v.plate}</option>)}</select></Field>
          <Field label="Klienti" required><select value={bookingForm.customer_id} onChange={e => { setBookingForm({ ...bookingForm, customer_id: e.target.value }); setShowQuickCustomer(false); }} required={!showQuickCustomer}><option value="">Zgjidh klientin</option>{data.customers.map(c => <option key={c.id} value={c.id}>{c.full_name} · {c.phone}</option>)}</select><button type="button" className="small-action quick-add-customer" onClick={() => { setShowQuickCustomer(v => !v); setBookingForm({ ...bookingForm, customer_id: '' }); }}>{showQuickCustomer ? 'Zgjidh klient ekzistues' : '+ Shto klient të ri'}</button></Field>
          {showQuickCustomer && <><Field label="Emri dhe mbiemri" required><input value={quickCustomerForm.full_name} onChange={e => setQuickCustomerForm({ ...quickCustomerForm, full_name: e.target.value })} placeholder="Emri i klientit" required/></Field><Field label="Telefoni" required><input value={quickCustomerForm.phone} onChange={e => setQuickCustomerForm({ ...quickCustomerForm, phone: e.target.value })} placeholder="+355..." required/></Field><Field label="Email"><input type="email" value={quickCustomerForm.email} onChange={e => setQuickCustomerForm({ ...quickCustomerForm, email: e.target.value })} placeholder="email@example.com"/></Field></>}
          <Field label="Data dhe ora e marrjes" required><input type="date" value={bookingForm.pickup_date} onChange={e => { const next = { ...bookingForm, pickup_date: e.target.value }; const days = rentalDaysForDates(next); setBookingForm({ ...next, total_price: next.pricing_type === 'daily' && next.daily_rate !== '' ? (days * Number(next.daily_rate)).toFixed(2) : next.total_price }); }} required/><input type="time" value={bookingForm.pickup_time} onChange={e => { const next = { ...bookingForm, pickup_time: e.target.value }; const days = rentalDaysForDates(next); setBookingForm({ ...next, total_price: next.pricing_type === 'daily' && next.daily_rate !== '' ? (days * Number(next.daily_rate)).toFixed(2) : next.total_price }); }} required/></Field>
          <Field label="Data dhe ora e kthimit" required><input type="date" min={bookingForm.pickup_date} value={bookingForm.return_date} onChange={e => { const next = { ...bookingForm, return_date: e.target.value }; const days = rentalDaysForDates(next); setBookingForm({ ...next, total_price: next.pricing_type === 'daily' && next.daily_rate !== '' ? (days * Number(next.daily_rate)).toFixed(2) : next.total_price }); }} required/><input type="time" value={bookingForm.return_time} onChange={e => { const next = { ...bookingForm, return_time: e.target.value }; const days = rentalDaysForDates(next); setBookingForm({ ...next, total_price: next.pricing_type === 'daily' && next.daily_rate !== '' ? (days * Number(next.daily_rate)).toFixed(2) : next.total_price }); }} required/></Field>
          <Field label="Mënyra e çmimit" required><select value={bookingForm.pricing_type} onChange={e => setBookingForm({ ...bookingForm, pricing_type: e.target.value, daily_rate: '', total_price: '' })}><option value="daily">Çmim ditor × ditë</option><option value="total">Çmim total i negociuar</option></select></Field>
          {bookingForm.pricing_type === 'daily' ? <>
            <Field label="Çmimi ditor (€)" required><input type="number" min="0.01" step="0.01" value={bookingForm.daily_rate} onChange={e => { const days = rentalDaysForDates(bookingForm); setBookingForm({ ...bookingForm, daily_rate: e.target.value, total_price: bookingForm.return_date && e.target.value !== '' && bookingTimestamp(bookingForm.return_date, bookingForm.return_time) > bookingTimestamp(bookingForm.pickup_date, bookingForm.pickup_time) ? (days * Number(e.target.value)).toFixed(2) : '' }); }} required/></Field>
            <Field label="Totali i llogaritur (€)"><input type="number" value={bookingForm.total_price} readOnly placeholder="Plotëso datat dhe çmimin ditor"/></Field>
          </> : <Field label="Çmimi total i marrëveshjes (€)" required><input type="number" min="0.01" step="0.01" value={bookingForm.total_price} onChange={e => setBookingForm({ ...bookingForm, total_price: e.target.value })} required/></Field>}
          {bookingForm.pricing_type === 'daily' && bookingForm.daily_rate !== '' && bookingForm.return_date && <div className="field full-field"><small>Ditë qiraje: {rentalDaysForDates(bookingForm)} · Çmimi ditor: {money(bookingForm.daily_rate)}</small></div>}
          <Field label="Statusi"><select value={bookingForm.status} onChange={e => setBookingForm({ ...bookingForm, status: e.target.value })}><option value="automatic">Automatikisht sipas datave</option><option value="reserved">E rezervuar (manual)</option><option value="active">Në përdorim (manual)</option><option value="completed">Përfunduar (manual)</option></select></Field>
          <div className="field full-field"><label>Shënime</label><textarea rows="2" value={bookingForm.notes} onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })} placeholder="Shënime për rezervimin..."/></div>
          <FormError error={error}/><FormActions onCancel={closeModal} saving={saving}/>
        </form>}
        {modal === 'expense' && <form onSubmit={saveExpense} className="form-grid"><Field label="Kategoria" required><select value={expenseForm.category} onChange={e => setExpenseForm({ ...expenseForm, category: e.target.value })}>{['Servis','Karburant','Siguracion','Taksa','Goma','Larje','Riparim','Tjetër'].map(v => <option key={v}>{v}</option>)}</select></Field><Field label="Makina (opsionale)"><select value={expenseForm.vehicle_id} onChange={e => setExpenseForm({ ...expenseForm, vehicle_id: e.target.value })}><option value="">Pa makinë specifike</option>{data.vehicles.map(v => <option key={v.id} value={v.id}>{v.brand} {v.model} · {v.plate}</option>)}</select></Field><Field label="Shuma (€)" required><input type="number" min="0.01" step="0.01" value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} required/></Field><Field label="Data" required><input type="date" value={expenseForm.expense_date} onChange={e => setExpenseForm({ ...expenseForm, expense_date: e.target.value })} required/></Field><div className="field full-field"><label>Përshkrimi</label><textarea rows="2" value={expenseForm.description} onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} placeholder="Detaje për shpenzimin..."/></div><FormError error={error}/><FormActions onCancel={closeModal} saving={saving}/></form>}
        {modal === 'payment' && <form onSubmit={savePayment} className="form-grid"><Field label="Rezervimi" required><select value={paymentForm.booking_id} onChange={e => setPaymentForm({ ...paymentForm, booking_id: e.target.value, amount: '' })} required><option value="">Zgjidh rezervimin</option>{data.bookings.filter(b => b.status !== 'cancelled' && Number(b.total_price || 0) > data.payments.filter(p => p.booking_id === b.id).reduce((sum,p) => sum + Number(p.amount || 0),0)).map(b => { const paid = data.payments.filter(p => p.booking_id === b.id).reduce((sum,p) => sum + Number(p.amount || 0),0); const due = Math.max(0, Number(b.total_price || 0) - paid); return <option key={b.id} value={b.id}>{customerName(data, b.customer_id)} · {vehicleName(data, b.vehicle_id)} · Mbetur {money(due)}</option>; })}</select></Field><Field label="Shuma (€)" required><input type="number" min="0.01" max={Math.max(0, Number(data.bookings.find(b => b.id === paymentForm.booking_id)?.total_price || 0) - data.payments.filter(p => p.booking_id === paymentForm.booking_id).reduce((sum,p) => sum + Number(p.amount || 0),0))} step="0.01" value={paymentForm.amount} onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })} required/></Field>
          {paymentForm.booking_id && <div className="field full-field"><small>Detyrimi i mbetur për këtë rezervim: <strong>{money(Math.max(0, Number(data.bookings.find(b => b.id === paymentForm.booking_id)?.total_price || 0) - data.payments.filter(p => p.booking_id === paymentForm.booking_id).reduce((sum,p) => sum + Number(p.amount || 0),0)))}</strong></small></div>}<Field label="Mënyra e pagesës"><select value={paymentForm.payment_method} onChange={e => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}><option>Cash</option><option>Bankë</option><option>Kartë</option><option>Tjetër</option></select></Field><Field label="Data" required><input type="date" value={paymentForm.payment_date} onChange={e => setPaymentForm({ ...paymentForm, payment_date: e.target.value })} required/></Field><div className="field full-field"><label>Shënime</label><input value={paymentForm.notes} onChange={e => setPaymentForm({ ...paymentForm, notes: e.target.value })} placeholder="P.sh. parapagim, pagesë finale..."/></div><FormError error={error}/><FormActions onCancel={closeModal} saving={saving}/></form>}
      </Modal>}
    </main>
  );
}

function LoginScreen({ email, setEmail, password, setPassword, onSubmit, error }) {
  return <main className="login-wrap"><div className="login-card"><div className="login-brand"><div className="brand-mark large"><CarFront size={27}/></div><div><strong>YoRent</strong><span>MANAGER</span></div></div><div className="login-title"><h1>Mirë se u ktheve</h1><p>Hyr në panelin e menaxhimit të flotës.</p></div><form onSubmit={onSubmit} className="login-form"><Field label="Email"><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required placeholder="admin@yorent.al"/></Field><Field label="Fjalëkalimi"><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••"/></Field>{error && <div className="inline-error">{error}</div>}<button className="primary-btn full-btn">Hyr në llogari</button></form><div className="login-note">Qasje vetëm për stafin e autorizuar.</div></div><div className="login-side"><div className="side-orb orb-one"/><div className="side-orb orb-two"/><div className="login-side-content"><div className="eyebrow light">YOURENT FLEET MANAGEMENT</div><h2>Flota nën kontroll.<br/>Biznesi në lëvizje.</h2><p>Menaxho makinat, rezervimet dhe financat në një panel të vetëm.</p><div className="side-stats"><div><CarFront/><span>Flota</span></div><div><CalendarDays/><span>Rezervime</span></div><div><BadgeEuro/><span>Financa</span></div></div></div></div></main>;
}

function SetupScreen() { return <main className="setup-wrap"><div className="setup-card"><div className="brand-mark large"><CarFront size={27}/></div><h1>Konfigurimi i YoRent</h1><p>Aplikacioni është gati, por ende nuk është lidhur me projektin Supabase.</p><ol><li>Krijo një projekt të ri në Supabase.</li><li>Ekzekuto skriptin <code>supabase/schema.sql</code> në SQL Editor.</li><li>Kopjo <code>.env.example</code> si <code>.env.local</code> dhe vendos URL + anon key.</li><li>Rinis aplikacionin me <code>npm run dev</code>.</li></ol><div className="setup-hint">Udhëzimet e plota janë te README.md brenda paketës së projektit.</div></div></main>; }

function Dashboard({ data, totals, setActive }) {
  const recent = [...data.bookings].slice(0, 5);
  const cards = [
    { label: 'Të ardhura të arkëtuara', value: money(totals.income), hint: `${data.payments.length} pagesa të regjistruara`, icon: Wallet, tone: 'green' },
    { label: 'Shpenzime gjithsej', value: money(totals.expenses), hint: `${data.expenses.length} shpenzime të regjistruara`, icon: Receipt, tone: 'orange' },
    { label: 'Diferenca', value: money(totals.profit), hint: 'Të ardhura minus shpenzime', icon: Activity, tone: 'blue' },
    { label: 'Rezervime aktive', value: totals.activeBookings, hint: `${totals.occupied} makina në përdorim / të rezervuara`, icon: CalendarDays, tone: 'purple' },
  ];
  return <><div className="stats-grid">{cards.map((c) => <div className="stat-card" key={c.label}><div className="stat-top"><span>{c.label}</span><div className={`stat-icon ${c.tone}`}><c.icon size={18}/></div></div><strong>{c.value}</strong><small>{c.hint}</small></div>)}</div><div className="dashboard-grid"><section className="panel fleet-panel"><div className="panel-head"><div><h2>Gjendja e flotës</h2><p>Statusi aktual i automjeteve</p></div><button className="text-btn" onClick={() => setActive('vehicles')}>Shiko flotën <ArrowUpRight size={15}/></button></div><div className="fleet-summary"><div className="fleet-number"><strong>{data.vehicles.length}</strong><span>Makina gjithsej</span></div><div className="fleet-bars"><div className="bar-row"><span className="dot green-dot"/>Të lira <strong>{Math.max(0, totals.available)}</strong></div><div className="bar-track"><i className="green-bar" style={{ width: `${data.vehicles.length ? Math.max(0, totals.available) / data.vehicles.length * 100 : 0}%` }}/></div><div className="bar-row"><span className="dot purple-dot"/>Të rezervuara / në përdorim <strong>{totals.occupied}</strong></div><div className="bar-track"><i className="purple-bar" style={{ width: `${data.vehicles.length ? totals.occupied / data.vehicles.length * 100 : 0}%` }}/></div><div className="bar-row"><span className="dot orange-dot"/>Në servis / joaktive <strong>{data.vehicles.filter(v => v.status !== 'active').length}</strong></div><div className="bar-track"><i className="orange-bar" style={{ width: `${data.vehicles.length ? data.vehicles.filter(v => v.status !== 'active').length / data.vehicles.length * 100 : 0}%` }}/></div></div></div><div className="fleet-footer"><span><CarFront size={16}/> {data.vehicles.length} automjete të regjistruara</span><span>{data.vehicles.length ? Math.round(totals.occupied / data.vehicles.length * 100) : 0}% e flotës e angazhuar</span></div></section><section className="panel quick-panel"><div className="panel-head"><div><h2>Veprime të shpejta</h2><p>Shko direkt te një modul</p></div></div><div className="quick-actions"><button onClick={() => setActive('bookings')}><div className="quick-icon blue"><CalendarDays/></div><span><strong>Rezervimet</strong><small>Menaxho qiratë</small></span><ArrowUpRight size={16}/></button><button onClick={() => setActive('payments')}><div className="quick-icon green"><CreditCard/></div><span><strong>Pagesat</strong><small>Regjistro arkëtimet</small></span><ArrowUpRight size={16}/></button><button onClick={() => setActive('expenses')}><div className="quick-icon orange"><Receipt/></div><span><strong>Shpenzimet</strong><small>Regjistro kostot</small></span><ArrowUpRight size={16}/></button></div></section></div><section className="panel table-panel"><div className="panel-head"><div><h2>Rezervimet e fundit</h2><p>Aktiviteti i fundit i flotës</p></div><button className="text-btn" onClick={() => setActive('bookings')}>Të gjitha rezervimet <ArrowUpRight size={15}/></button></div><BookingTable bookings={recent} data={data}/></section></>;
}

function Vehicles({ data, search, setSearch, onStatus, onEdit, onDelete }) {
  const rows = data.vehicles.filter(v => `${v.brand} ${v.model} ${v.plate}`.toLowerCase().includes(search.toLowerCase()));
  return <><SearchBar value={search} onChange={setSearch} placeholder="Kërko sipas markës, modelit ose targës..."/><section className="panel table-panel"><div className="panel-head"><div><h2>Flota e automjeteve</h2><p>{data.vehicles.length} makina të regjistruara</p></div></div><div className="table-wrap"><table><thead><tr><th>Automjeti</th><th>Targa</th><th>Viti</th><th>Qiraja</th><th>Statusi i makinës</th><th>Veprim</th></tr></thead><tbody>{rows.map(v => <tr key={v.id}><td><div className="vehicle-cell"><div className="mini-car"><CarFront size={18}/></div><strong>{v.brand} {v.model}</strong></div></td><td><span className="plate">{v.plate}</span></td><td>{v.year || '—'}</td><td>{(() => { const b = data.bookings.find(item => item.vehicle_id === v.id && item.status === 'active'); return b ? <span className="status status-active">Në përdorim</span> : data.bookings.some(item => item.vehicle_id === v.id && item.status === 'reserved') ? <span className="status status-reserved">E rezervuar</span> : <span className="status status-completed">E lirë</span>; })()}</td><td><select className="table-select" value={v.status} onChange={e => onStatus(v.id,e.target.value)}><option value="active">Aktive</option><option value="maintenance">Në servis</option><option value="inactive">Joaktive</option></select></td><td><div className="row-actions"><button className="small-action" onClick={() => onEdit(v)}>Modifiko</button><button className="small-action delete-action" title="Fshi makinën" onClick={() => onDelete(v.id)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{!rows.length && <EmptyState text="Nuk u gjet asnjë makinë. Shto makinën e parë për të nisur."/>}</div></section></>;
}
function Bookings({ data, search, setSearch, onStatus, onDelete }) {
  const rows = data.bookings.filter(b => { const customer = data.customers.find(c => c.id === b.customer_id); const vehicle = data.vehicles.find(v => v.id === b.vehicle_id); const haystack = [customer?.full_name, customer?.phone, customer?.email, vehicle?.brand, vehicle?.model, vehicle?.plate, b.status, b.pickup_date, b.return_date, b.notes, b.total_price].join(' ').toLowerCase(); return haystack.includes(search.toLowerCase().trim()); });
  return <><SearchBar value={search} onChange={setSearch} placeholder="Kërko klientin, makinën ose statusin..."/><section className="panel table-panel"><div className="panel-head"><div><h2>Lista e rezervimeve</h2><p>{data.bookings.length} rezervime gjithsej</p></div></div><div className="table-wrap"><table><thead><tr><th>Klienti / makina</th><th>Marrja</th><th>Kthimi</th><th>Totali</th><th>Paguar</th><th>Mbetur</th><th>Statusi</th><th>Veprim</th></tr></thead><tbody>{rows.map(b => <tr key={b.id}><td><div className="primary-cell"><strong>{customerName(data,b.customer_id)}</strong><span>{vehicleName(data,b.vehicle_id)}</span></div></td><td>{dateLabel(b.pickup_date)} · {(b.pickup_time || '10:00').slice(0,5)}</td><td>{dateLabel(b.return_date)} · {(b.return_time || '10:00').slice(0,5)}</td><td className="amount">{money(b.total_price)}</td><td className="amount positive">{money(data.payments.filter(p => p.booking_id === b.id).reduce((sum,p) => sum + Number(p.amount || 0),0))}</td><td className="amount">{money(Math.max(0, Number(b.total_price || 0) - data.payments.filter(p => p.booking_id === b.id).reduce((sum,p) => sum + Number(p.amount || 0),0)))}</td><td><Status status={b.status}/></td><td><div className="row-actions"><select className="table-select" value={b.status_manual_override ? b.status : 'automatic'} onChange={e => onStatus(b.id,e.target.value)}><option value="automatic">Automatik</option><option value="reserved">E rezervuar (manual)</option><option value="active">Në përdorim (manual)</option><option value="completed">Përfunduar (manual)</option><option value="cancelled">Anulo</option></select><button className="small-action delete-action" title="Fshi rezervimin" onClick={() => onDelete(b.id)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{!rows.length && <EmptyState text="Nuk ka rezervime për t'u shfaqur."/>}</div></section></>;
}
function Customers({ data, search, setSearch, onEdit, onDelete }) { const rows = data.customers.filter(c => `${c.full_name} ${c.phone} ${c.email || ''}`.toLowerCase().includes(search.toLowerCase())); return <><SearchBar value={search} onChange={setSearch} placeholder="Kërko emrin, telefonin ose email-in..."/><section className="panel table-panel"><div className="panel-head"><div><h2>Klientët</h2><p>{data.customers.length} klientë të regjistruar</p></div></div><div className="table-wrap"><table><thead><tr><th>Emri</th><th>Telefoni</th><th>Email</th><th>Rezervime</th><th>Veprim</th></tr></thead><tbody>{rows.map(c => <tr key={c.id}><td><div className="customer-cell"><div className="avatar soft-avatar">{c.full_name.slice(0,1).toUpperCase()}</div><strong>{c.full_name}</strong></div></td><td>{c.phone}</td><td>{c.email || '—'}</td><td>{data.bookings.filter(b => b.customer_id === c.id).length}</td><td><div className="row-actions"><button className="small-action" onClick={() => onEdit(c)}>Modifiko</button><button className="small-action delete-action" title="Fshi klientin" onClick={() => onDelete(c.id)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{!rows.length && <EmptyState text="Nuk ka klientë të regjistruar."/>}</div></section></>; }
function Payments({ data, search, setSearch, onDelete }) { const rows = data.payments.filter(p => `${customerName(data, data.bookings.find(b => b.id === p.booking_id)?.customer_id)} ${p.payment_method} ${p.notes || ''}`.toLowerCase().includes(search.toLowerCase())); return <><SearchBar value={search} onChange={setSearch} placeholder="Kërko sipas klientit ose mënyrës së pagesës..."/><section className="panel table-panel"><div className="panel-head"><div><h2>Pagesat e regjistruara</h2><p>Totali i arkëtimeve: <b>{money(data.payments.reduce((s,p)=>s+Number(p.amount||0),0))}</b></p></div></div><div className="table-wrap"><table><thead><tr><th>Klienti</th><th>Data</th><th>Mënyra</th><th>Shënime</th><th>Shuma</th><th>Veprim</th></tr></thead><tbody>{rows.map(p => <tr key={p.id}><td>{customerName(data,data.bookings.find(b => b.id === p.booking_id)?.customer_id)}</td><td>{dateLabel(p.payment_date)}</td><td>{p.payment_method}</td><td>{p.notes || '—'}</td><td className="amount positive">+{money(p.amount)}</td><td><button className="small-action delete-action" title="Fshi pagesën" onClick={() => onDelete(p.id)}><Trash2 size={15}/></button></td></tr>)}</tbody></table>{!rows.length && <EmptyState text="Nuk ka pagesa të regjistruara."/>}</div></section></>; }
function Expenses({ data, search, setSearch }) { const rows = data.expenses.filter(e => `${e.category} ${e.description || ''} ${vehicleName(data,e.vehicle_id)}`.toLowerCase().includes(search.toLowerCase())); return <><SearchBar value={search} onChange={setSearch} placeholder="Kërko kategori, përshkrim ose makinë..."/><section className="panel table-panel"><div className="panel-head"><div><h2>Shpenzimet</h2><p>Totali i shpenzimeve: <b>{money(data.expenses.reduce((s,e)=>s+Number(e.amount||0),0))}</b></p></div></div><div className="table-wrap"><table><thead><tr><th>Kategoria</th><th>Automjeti</th><th>Përshkrimi</th><th>Data</th><th>Shuma</th></tr></thead><tbody>{rows.map(e => <tr key={e.id}><td><span className="category-pill">{e.category}</span></td><td>{vehicleName(data,e.vehicle_id)}</td><td>{e.description || '—'}</td><td>{dateLabel(e.expense_date)}</td><td className="amount negative">-{money(e.amount)}</td></tr>)}</tbody></table>{!rows.length && <EmptyState text="Nuk ka shpenzime të regjistruara."/>}</div></section></>; }


function Reports({ data }) {
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth()+1).padStart(2,'0'));
  const [year, setYear] = useState(String(now.getFullYear()));
  const monthNames = ['Janar','Shkurt','Mars','Prill','Maj','Qershor','Korrik','Gusht','Shtator','Tetor','Nëntor','Dhjetor'];
  const matches = (date, kind) => kind === 'month' ? String(date || '').startsWith(`${year}-${month}-`) : String(date || '').startsWith(`${year}-`);
  const build = (kind) => {
    const payments = data.payments.filter(p => matches(p.payment_date,kind));
    const expenses = data.expenses.filter(e => matches(e.expense_date,kind));
    const bookings = data.bookings.filter(b => matches(b.pickup_date,kind) && b.status !== 'cancelled');
    const income = payments.reduce((s,p)=>s+Number(p.amount||0),0);
    const costs = expenses.reduce((s,e)=>s+Number(e.amount||0),0);
    const due = bookings.reduce((s,b)=>s+Math.max(0,Number(b.total_price||0)-data.payments.filter(p=>p.booking_id===b.id).reduce((n,p)=>n+Number(p.amount||0),0)),0);
    const cars = data.vehicles.map(v=>{
      const bookingIds = new Set(data.bookings.filter(b=>b.vehicle_id===v.id && b.status!=='cancelled').map(b=>b.id));
      const carIncome = payments.filter(p=>bookingIds.has(p.booking_id)).reduce((s,p)=>s+Number(p.amount||0),0);
      const carCosts = expenses.filter(e=>e.vehicle_id===v.id).reduce((s,e)=>s+Number(e.amount||0),0);
      return {name:`${v.brand} ${v.model} · ${v.plate}`,income:carIncome,costs:carCosts,profit:carIncome-carCosts};
    }).filter(v=>v.income||v.costs);
    return {income,costs,profit:income-costs,due,bookings:bookings.length,cars};
  };
  function exportPdf(kind) {
    const r=build(kind);
    const period=kind==='month'?`${monthNames[Number(month)-1]} ${year}`:year;
    const rows=r.cars.map(v=>`<tr><td>${escapeReport(v.name)}</td><td>${money(v.income)}</td><td>${money(v.costs)}</td><td>${money(v.profit)}</td></tr>`).join('');
    const html=`<!doctype html><html lang="sq"><head><meta charset="utf-8"><title>YoRent - Raporti ${period}</title><style>body{font-family:Arial,sans-serif;color:#172321;padding:30px}h1{color:#145d46;margin-bottom:5px}p{color:#64736c}.cards{display:flex;gap:10px;margin:22px 0}.card{border:1px solid #dce6df;border-radius:8px;padding:13px;flex:1}.card small{display:block;color:#64736c;margin-bottom:8px}.card strong{font-size:19px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{text-align:left;padding:10px;border-bottom:1px solid #e5ece7;font-size:12px}th{background:#f2f7f4}.note{margin-top:22px;font-size:10px;color:#718078}@media print{body{padding:0}}</style></head><body><h1>YoRent Manager</h1><p>Raporti financiar · ${period}</p><div class="cards"><div class="card"><small>Të ardhura të arkëtuara</small><strong>${money(r.income)}</strong></div><div class="card"><small>Shpenzime</small><strong>${money(r.costs)}</strong></div><div class="card"><small>Fitim neto</small><strong>${money(r.profit)}</strong></div><div class="card"><small>Mbetur për t'u paguar</small><strong>${money(r.due)}</strong></div></div><p>Rezervime të nisura në periudhë: <b>${r.bookings}</b></p><h2>Rentabiliteti sipas automjetit</h2><table><thead><tr><th>Automjeti</th><th>Të ardhura</th><th>Shpenzime</th><th>Diferenca</th></tr></thead><tbody>${rows||'<tr><td colspan="4">Nuk ka aktivitet financiar në këtë periudhë.</td></tr>'}</tbody></table><div class="note">Të ardhurat bazohen në datën e arkëtimit. Shpenzimet pa automjet përfshihen në totalin e biznesit, jo në rentabilitetin individual të makinave.</div><script>window.onload=()=>window.print();</script></body></html>`;
    const win=window.open('','_blank');
    if(!win){alert('Lejo hapjen e dritares për të krijuar PDF.');return;}
    win.document.open();win.document.write(html);win.document.close();
  }
  const m=build('month');
  return <><section className="panel table-panel"><div className="panel-head"><div><h2>Raportet financiare</h2><p>Shkarko raportin mujor ose vjetor në PDF.</p></div></div><div className="form-grid"><Field label="Muaji"><select value={month} onChange={e=>setMonth(e.target.value)}>{monthNames.map((n,i)=><option key={n} value={String(i+1).padStart(2,'0')}>{n}</option>)}</select></Field><Field label="Viti"><select value={year} onChange={e=>setYear(e.target.value)}>{Array.from({length:8},(_,i)=>String(now.getFullYear()-5+i)).map(y=><option key={y}>{y}</option>)}</select></Field><div className="form-actions form-full"><button className="primary-btn" onClick={()=>exportPdf('month')}>Shkarko raportin mujor PDF</button><button className="secondary-btn" onClick={()=>exportPdf('year')}>Shkarko raportin vjetor PDF</button></div></div></section><div className="stats-grid"><div className="stat-card"><div className="stat-top"><span>Të ardhura · Muaji</span></div><strong>{money(m.income)}</strong><small>{monthNames[Number(month)-1]} {year}</small></div><div className="stat-card"><div className="stat-top"><span>Shpenzime · Muaji</span></div><strong>{money(m.costs)}</strong><small>Shpenzime të regjistruara</small></div><div className="stat-card"><div className="stat-top"><span>Fitim neto · Muaji</span></div><strong>{money(m.profit)}</strong><small>Të ardhura minus shpenzime</small></div><div className="stat-card"><div className="stat-top"><span>Mbetur për t&apos;u paguar</span></div><strong>{money(m.due)}</strong><small>Rezervimet e nisura këtë muaj</small></div></div><section className="panel table-panel"><div className="panel-head"><div><h2>Fitimi sipas automjetit</h2><p>Arkëtime dhe shpenzime për muajin e zgjedhur.</p></div></div><div className="table-wrap"><table><thead><tr><th>Automjeti</th><th>Të ardhura</th><th>Shpenzime</th><th>Diferenca</th></tr></thead><tbody>{m.cars.map(v=><tr key={v.name}><td><strong>{v.name}</strong></td><td className="amount positive">{money(v.income)}</td><td className="amount negative">{money(v.costs)}</td><td className="amount">{money(v.profit)}</td></tr>)}</tbody></table>{!m.cars.length&&<EmptyState text="Nuk ka aktivitet financiar për këtë muaj."/>}</div></section></>;
}
function escapeReport(value) { return String(value||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])); }

function BookingTable({ bookings, data }) { return <div className="table-wrap"><table><thead><tr><th>Klienti</th><th>Automjeti</th><th>Periudha</th><th>Totali</th><th>Statusi</th></tr></thead><tbody>{bookings.map(b => <tr key={b.id}><td><strong>{customerName(data,b.customer_id)}</strong></td><td>{vehicleName(data,b.vehicle_id)}</td><td>{dateLabel(b.pickup_date)} {(b.pickup_time || '10:00').slice(0,5)} – {dateLabel(b.return_date)} {(b.return_time || '10:00').slice(0,5)}</td><td className="amount">{money(b.total_price)}</td><td><Status status={b.status}/></td></tr>)}</tbody></table>{!bookings.length && <EmptyState text="Ende nuk ka rezervime. Shto rezervimin e parë."/>}</div>; }
function SearchBar({ value, onChange, placeholder }) { return <div className="search-wrap"><Search size={17}/><input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}/></div>; }
function Status({ status, type }) { const labels = type === 'vehicle' ? { active: 'Aktive', maintenance: 'Në servis', inactive: 'Joaktive' } : { reserved: 'E rezervuar', active: 'Në përdorim', completed: 'Përfunduar', cancelled: 'Anuluar' }; return <span className={`status status-${status}`}>{labels[status] || status}</span>; }
function EmptyState({ text }) { return <div className="empty-state"><div className="empty-icon"><ClipboardList size={22}/></div><p>{text}</p></div>; }
function Modal({ title, onClose, children }) { return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="modal"><div className="modal-head"><div><span className="eyebrow">YOURENT</span><h2>{title}</h2></div><button className="icon-btn" onClick={onClose}><X size={19}/></button></div>{children}</div></div>; }
function Field({ label, required, children }) { return <div className="field"><label>{label}{required && <span> *</span>}</label>{children}</div>; }
function FormError({ error }) { return error ? <div className="inline-error form-full">{error}</div> : null; }
function FormActions({ onCancel, saving }) { return <div className="form-actions form-full"><button type="button" className="secondary-btn" onClick={onCancel}>Anulo</button><button className="primary-btn" disabled={saving}>{saving ? 'Duke ruajtur...' : 'Ruaj të dhënat'}</button></div>; }
function customerName(data, id) { return data.customers.find(c => c.id === id)?.full_name || 'Klient i fshirë'; }
function vehicleName(data, id) { if (!id) return '—'; const v = data.vehicles.find(x => x.id === id); return v ? `${v.brand} ${v.model}` : 'Automjet i fshirë'; }
