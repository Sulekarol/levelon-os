import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Calculator,
  Kanban,
  Users,
  ShieldCheck,
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Copy,
  Check,
  Search,
  Cloud,
  CloudOff,
  Loader2,
  Hammer,
  TrendingUp,
  LogOut,
  Lock,
} from 'lucide-react';
import { loadData, saveData, subscribeToData } from './storage';
import { supabase, isSupabaseConfigured } from './supabaseClient';

const STORAGE_KEYS = {
  orders: 'levelon_orders',
  clients: 'levelon_clients',
  tasks: 'levelon_tasks',
};

const ROLE_LABELS = {
  owner: 'Właściciel',
  partner: 'Wspólnik (produkcja stopni)',
  viewer: 'Podgląd',
};

const STAGES = [
  { id: 'wycena', label: 'Wycena', color: 'border-zinc-600' },
  { id: 'pomiar', label: 'Pomiar', color: 'border-blue-500/60' },
  { id: 'produkcja', label: 'Produkcja', color: 'border-amber-500/80' },
  { id: 'montaz', label: 'Montaż', color: 'border-purple-500/70' },
  { id: 'gotowe', label: 'Zakończone', color: 'border-emerald-500/70' },
];

const WORKSHOP_STAGES = [
  {
    id: 'material',
    label: 'Czekają na materiał',
    short: 'Materiał',
    badge: 'bg-zinc-800 text-zinc-200 border-zinc-700',
  },
  {
    id: 'spawanie',
    label: 'Oczekuje na rozpoczęcie spawania',
    short: 'Spawanie',
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  },
  {
    id: 'malarnia',
    label: 'Na malarni',
    short: 'Malarnia',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  },
  {
    id: 'stopnie',
    label: 'Oczekuje na stopnie',
    short: 'Stopnie',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  {
    id: 'montaz',
    label: 'Oczekuje na montaż',
    short: 'Montaż',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
];

const STEP_PRODUCTION_STAGES = [
  { id: 'tartak', label: 'Tartak / surowiec' },
  { id: 'formatowanie', label: 'Cięcie i klejenie' },
  { id: 'wykonczenie', label: 'Szlif / bejca / olej' },
  { id: 'gotowe', label: 'Gotowe do montażu' },
];

const WOOD_OPTIONS = [
  { id: 'jesion', label: 'Jesion', rate: 420 },
  { id: 'dab_rustyk', label: 'Dąb rustyk', rate: 480 },
  { id: 'dab_aa', label: 'Dąb klasa AA', rate: 590 },
];

const BALUSTRADE_RATES = {
  steel: { label: 'Stalowa', rate: 780 },
  glass: { label: 'Szklana', rate: 1350 },
  none: { label: 'Brak', rate: 0 },
};

const INITIAL_ORDERS = [
  {
    id: 'ord-1',
    client: 'Marek Kowalski',
    location: 'Tarnów',
    title: 'Schody zabiegowe – belka centralna + dąb AA',
    value: 28500,
    stage: 'produkcja',
    workshopStage: 'malarnia',
    stepsStage: 'wykonczenie',
    decisionNote: 'Po odbiorze z malarni priorytet na montaż w piątek',
    date: '2026-12-20',
  },
  {
    id: 'ord-2',
    client: 'Anna Nowak',
    location: 'Brzesko',
    title: 'Konstrukcja policzkowa zygzak + jesion',
    value: 34200,
    stage: 'pomiar',
    workshopStage: 'spawanie',
    stepsStage: 'formatowanie',
    decisionNote: 'Potwierdzić wymiar otworu przed cięciem blachy',
    date: '2026-12-24',
  },
  {
    id: 'ord-3',
    client: 'Piotr Zieliński',
    location: 'Kraków',
    title: 'Balustrada stalowa + 17 stopni dąb rustyk',
    value: 19800,
    stage: 'wycena',
    workshopStage: 'material',
    stepsStage: 'tartak',
    decisionNote: 'Czeka na akceptację zaliczki',
    date: '2026-12-27',
  },
];

const INITIAL_CLIENTS = [
  {
    id: 'cli-1',
    name: 'Marek Kowalski',
    phone: '601 234 567',
    city: 'Tarnów',
    notes: 'Dom w stanie deweloperskim, montaż w styczniu',
  },
  {
    id: 'cli-2',
    name: 'Anna Nowak',
    phone: '502 987 654',
    city: 'Brzesko',
    notes: 'Interesuje ją czarny mat RAL 9005',
  },
];

const INITIAL_TASKS = [
  { id: 't-1', text: 'Potwierdzić grubość stopni dąb AA na tartaku', done: false },
  { id: 't-2', text: 'Wystawić fakturę zaliczkową w Comarch Betterfly', done: false },
  { id: 't-3', text: 'Wysłać pomiar dla zlecenia w Brzesku', done: true },
];

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [userRole, setUserRole] = useState(isSupabaseConfigured ? 'viewer' : 'owner');
  const [roleLoading, setRoleLoading] = useState(false);
  const [rolesList, setRolesList] = useState([]);
  const [rolesMessage, setRolesMessage] = useState('');
  const [newRoleForm, setNewRoleForm] = useState({
    email: '',
    displayName: '',
    role: 'partner',
  });

  const [tab, setTab] = useState('dashboard');
  const [workshopFilter, setWorkshopFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState(isSupabaseConfigured ? 'cloud' : 'local');

  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [clients, setClients] = useState(INITIAL_CLIENTS);
  const [tasks, setTasks] = useState(INITIAL_TASKS);

  const [newTaskText, setNewTaskText] = useState('');
  const [newOrder, setNewOrder] = useState({
    client: '',
    location: '',
    title: '',
    value: '',
    workshopStage: 'material',
    stepsStage: 'tartak',
  });
  const [clientSearch, setClientSearch] = useState('');
  const [newClient, setNewClient] = useState({ name: '', phone: '', city: '', notes: '' });

  const [calc, setCalc] = useState({
    clientName: '',
    structure: 'centralna',
    floorHeightCm: 280,
    openingWidthCm: 100,
    openingLengthCm: 340,
    steps: 16,
    woodMode: 'single',
    wood: 'dab_aa',
    balustradeType: 'steel',
    balustradeMeters: 6,
    distanceKm: 30,
    marginPercent: 25,
    vatRate: 8,
  });
  const [copiedQuote, setCopiedQuote] = useState(false);

  const isOwner = userRole === 'owner';
  const isPartner = userRole === 'partner';
  const canEditWorkshop = isOwner || isPartner;
  const canManageDecisions = isOwner;

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchRoles = async (currentEmail) => {
    if (!isSupabaseConfigured || !supabase || !currentEmail) return;

    setRoleLoading(true);
    const normalized = currentEmail.toLowerCase();

    const { data, error } = await supabase
      .from('user_roles')
      .select('id, email, role, display_name')
      .order('created_at', { ascending: true });

    if (error) {
      const { data: ownRow } = await supabase
        .from('user_roles')
        .select('id, email, role, display_name')
        .eq('email', normalized)
        .maybeSingle();

      setUserRole(ownRow?.role || 'viewer');
      setRolesList(ownRow ? [ownRow] : []);
      setRoleLoading(false);
      return;
    }

    const list = data || [];
    setRolesList(list);
    const found = list.find((r) => (r.email || '').toLowerCase() === normalized);
    setUserRole(found?.role || 'viewer');
    setRoleLoading(false);
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !session?.user?.email) {
      setUserRole(isSupabaseConfigured ? 'viewer' : 'owner');
      setRolesList([]);
      return;
    }
    fetchRoles(session.user.email);
  }, [session]);

  useEffect(() => {
    if (isSupabaseConfigured && !session) return;

    let active = true;

    async function init() {
      setLoading(true);
      const [loadedOrders, loadedClients, loadedTasks] = await Promise.all([
        loadData(STORAGE_KEYS.orders, INITIAL_ORDERS),
        loadData(STORAGE_KEYS.clients, INITIAL_CLIENTS),
        loadData(STORAGE_KEYS.tasks, INITIAL_TASKS),
      ]);

      if (!active) return;
      setOrders(loadedOrders);
      setClients(loadedClients);
      setTasks(loadedTasks);
      setLoading(false);
    }

    init();

    const unsubscribe = subscribeToData((key, value) => {
      if (key === STORAGE_KEYS.orders) setOrders(value);
      if (key === STORAGE_KEYS.clients) setClients(value);
      if (key === STORAGE_KEYS.tasks) setTasks(value);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [session]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthError('');
    setAuthSubmitting(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setAuthError(error.message || 'Nieprawidłowy e-mail lub hasło.');
    }
    setAuthSubmitting(false);
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUserRole('viewer');
    setTab('dashboard');
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!isOwner || !supabase) return;
    const cleanEmail = newRoleForm.email.trim().toLowerCase();
    if (!cleanEmail) return;

    setRolesMessage('');
    const { error } = await supabase.from('user_roles').upsert(
      {
        email: cleanEmail,
        display_name: newRoleForm.displayName.trim() || null,
        role: newRoleForm.role,
      },
      { onConflict: 'email' }
    );

    if (error) {
      setRolesMessage(`Błąd: ${error.message}`);
      return;
    }

    setNewRoleForm({ email: '', displayName: '', role: 'partner' });
    setRolesMessage('Zapisano rolę w Supabase.');
    await fetchRoles(session.user.email);
  };

  const handleUpdateRole = async (rowEmail, nextRole) => {
    if (!isOwner || !supabase) return;
    setRolesMessage('');
    const { error } = await supabase
      .from('user_roles')
      .update({ role: nextRole })
      .eq('email', rowEmail.toLowerCase());

    if (error) {
      setRolesMessage(`Błąd: ${error.message}`);
      return;
    }

    setRolesMessage('Zaktualizowano uprawnienia.');
    await fetchRoles(session.user.email);
  };

  const handleDeleteRole = async (rowEmail) => {
    if (!isOwner || !supabase) return;
    if (rowEmail.toLowerCase() === (session?.user?.email || '').toLowerCase()) {
      setRolesMessage('Nie możesz usunąć własnego konta właściciela.');
      return;
    }

    setRolesMessage('');
    const { error } = await supabase
      .from('user_roles')
      .delete()
      .eq('email', rowEmail.toLowerCase());

    if (error) {
      setRolesMessage(`Błąd: ${error.message}`);
      return;
    }

    setRolesMessage('Usunięto wpis z tabeli ról.');
    await fetchRoles(session.user.email);
  };

  const persistOrders = async (next) => {
    setOrders(next);
    setSyncStatus('saving');
    const res = await saveData(STORAGE_KEYS.orders, next);
    setSyncStatus(res.ok ? (res.mode === 'cloud' ? 'cloud' : 'local') : 'error');
  };

  const persistClients = async (next) => {
    setClients(next);
    setSyncStatus('saving');
    const res = await saveData(STORAGE_KEYS.clients, next);
    setSyncStatus(res.ok ? (res.mode === 'cloud' ? 'cloud' : 'local') : 'error');
  };

  const persistTasks = async (next) => {
    setTasks(next);
    setSyncStatus('saving');
    const res = await saveData(STORAGE_KEYS.tasks, next);
    setSyncStatus(res.ok ? (res.mode === 'cloud' ? 'cloud' : 'local') : 'error');
  };

  const geometry = useMemo(() => {
    const height = Number(calc.floorHeightCm) || 0;
    const width = Number(calc.openingWidthCm) || 0;
    const length = Number(calc.openingLengthCm) || 0;
    const steps = Math.max(1, Number(calc.steps) || 1);

    const suggestedSteps = height > 0 ? Math.max(10, Math.round(height / 18)) : 16;
    const riserCm = height > 0 ? height / steps : 0;
    const isRiserSteep = riserCm > 20 || riserCm < 15.5;
    const isNarrow = width > 0 && width < 85;
    const needsTurn = height > 0 && length > 0 && length / height < 1.15;

    return { suggestedSteps, riserCm, isRiserSteep, isNarrow, needsTurn };
  }, [calc.floorHeightCm, calc.openingWidthCm, calc.openingLengthCm, calc.steps]);

  const quoteVariants = useMemo(() => {
    const structureBase =
      calc.structure === 'centralna' ? 9500 : calc.structure === 'zygzak' ? 12800 : 11200;
    const balInfo = BALUSTRADE_RATES[calc.balustradeType] || BALUSTRADE_RATES.steel;
    const balustradeCost = (Number(calc.balustradeMeters) || 0) * balInfo.rate;
    const transportCost = (Number(calc.distanceKm) || 0) * 2 * 4.5;
    const marginMult = 1 + (Number(calc.marginPercent) || 0) / 100;
    const vatMult = 1 + (Number(calc.vatRate) || 8) / 100;

    const list =
      calc.woodMode === 'compare_all'
        ? WOOD_OPTIONS
        : WOOD_OPTIONS.filter((w) => w.id === calc.wood);

    return list.map((w) => {
      const stepsCost = (Number(calc.steps) || 0) * w.rate;
      const baseCost = structureBase + stepsCost + balustradeCost + transportCost;
      const netto = Math.round(baseCost * marginMult);
      const brutto = Math.round(netto * vatMult);
      return { ...w, netto, brutto };
    });
  }, [calc]);

  const quote = quoteVariants[0] || { netto: 0, brutto: 0, label: 'Dąb klasa AA' };

  const quoteMessage = useMemo(() => {
    const structureLabel =
      calc.structure === 'centralna'
        ? 'na belce centralnej'
        : calc.structure === 'zygzak'
        ? 'konstrukcji zygzak z blachy'
        : 'konstrukcji policzkowej';
    const balInfo = BALUSTRADE_RATES[calc.balustradeType] || BALUSTRADE_RATES.steel;
    const balLine =
      calc.balustradeType === 'none'
        ? 'bez balustrady'
        : `z balustradą (${balInfo.label.toLowerCase()}, ${calc.balustradeMeters} mb)`;
    const dimsLine = `Wymiary miejsca na schody: ${calc.openingWidthCm} × ${calc.openingLengthCm} cm, wys. podłoga–podłoga: ${calc.floorHeightCm} cm.`;

    const pricesBlock =
      calc.woodMode === 'compare_all'
        ? quoteVariants
            .map(
              (v) =>
                `• ${v.label}: ${v.netto.toLocaleString('pl-PL')} zł netto / ${v.brutto.toLocaleString('pl-PL')} zł brutto (${calc.vatRate}% VAT)`
            )
            .join('\n')
        : `Drewno: ${quote.label}\nSzacowana kwota netto: ${quote.netto.toLocaleString('pl-PL')} zł\nSzacowana kwota brutto (${calc.vatRate}% VAT): ${quote.brutto.toLocaleString('pl-PL')} zł`;

    return `Dzień dobry${calc.clientName ? ` ${calc.clientName}` : ''},\n\nprzesyłam wstępną wycenę wykonania i montażu schodów (${calc.steps} stopni) ${structureLabel} ${balLine}.\n${dimsLine}\n\n${pricesBlock}\n\nW razie pytań lub chęci umówienia pomiaru zapraszam do kontaktu!\nPozdrawiam,\nLevelon.pl`;
  }, [calc, quote, quoteVariants]);

  const activeOrders = useMemo(() => orders.filter((o) => o.stage !== 'gotowe'), [orders]);

  const totalPipeline = activeOrders.reduce((acc, o) => acc + Number(o.value || 0), 0);
  const completedRevenue = orders
    .filter((o) => o.stage === 'gotowe')
    .reduce((acc, o) => acc + Number(o.value || 0), 0);
  const activeCount = activeOrders.length;
  const monthlyGoal = 80000;
  const goalPercent = Math.min(
    100,
    Math.round(((totalPipeline + completedRevenue) / monthlyGoal) * 100)
  );

  const updateOrderWorkshopStage = (orderId, workshopStage) => {
    if (!canEditWorkshop) return;
    persistOrders(orders.map((o) => (o.id === orderId ? { ...o, workshopStage } : o)));
  };

  const updateOrderStepsStage = (orderId, stepsStage) => {
    if (!canEditWorkshop) return;
    persistOrders(orders.map((o) => (o.id === orderId ? { ...o, stepsStage } : o)));
  };

  const updateOrderDecisionNote = (orderId, decisionNote) => {
    if (!canManageDecisions) return;
    persistOrders(orders.map((o) => (o.id === orderId ? { ...o, decisionNote } : o)));
  };

  const handleAddTask = (e) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    persistTasks([{ id: `t-${Date.now()}`, text: newTaskText.trim(), done: false }, ...tasks]);
    setNewTaskText('');
  };

  const toggleTask = (id) => {
    persistTasks(tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const deleteTask = (id) => {
    persistTasks(tasks.filter((t) => t.id !== id));
  };

  const handleAddOrder = (e) => {
    e.preventDefault();
    if (!newOrder.client.trim() || !newOrder.title.trim()) return;
    persistOrders([
      {
        id: `ord-${Date.now()}`,
        client: newOrder.client.trim(),
        location: newOrder.location.trim() || 'Małopolska',
        title: newOrder.title.trim(),
        value: Number(newOrder.value) || 0,
        stage: 'wycena',
        workshopStage: newOrder.workshopStage || 'material',
        stepsStage: newOrder.stepsStage || 'tartak',
        decisionNote: '',
        date: new Date().toISOString().slice(0, 10),
      },
      ...orders,
    ]);
    setNewOrder({
      client: '',
      location: '',
      title: '',
      value: '',
      workshopStage: 'material',
      stepsStage: 'tartak',
    });
  };

  const moveOrder = (id, dir) => {
    const next = orders.map((o) => {
      if (o.id !== id) return o;
      const idx = STAGES.findIndex((s) => s.id === o.stage);
      const nextIdx = Math.max(0, Math.min(STAGES.length - 1, idx + dir));
      return { ...o, stage: STAGES[nextIdx].id };
    });
    persistOrders(next);
  };

  const deleteOrder = (id) => {
    if (!canManageDecisions) return;
    persistOrders(orders.filter((o) => o.id !== id));
  };

  const handleSaveQuoteToKanban = () => {
    const structureLabel =
      calc.structure === 'centralna'
        ? 'Belka centralna'
        : calc.structure === 'zygzak'
        ? 'Zygzak'
        : 'Policzkowe';
    const balInfo = BALUSTRADE_RATES[calc.balustradeType] || BALUSTRADE_RATES.steel;
    const woodSummary =
      calc.woodMode === 'compare_all' ? 'porównanie 3 gatunków' : quote.label;
    const order = {
      id: `ord-${Date.now()}`,
      client: calc.clientName.trim() || 'Nowy klient (wycena)',
      location: `${calc.distanceKm} km`,
      title: `${structureLabel}, ${calc.steps} st. (${woodSummary}, bal. ${balInfo.label.toLowerCase()})`,
      value: quote.brutto,
      stage: 'wycena',
      workshopStage: 'material',
      stepsStage: 'tartak',
      decisionNote: '',
      date: new Date().toISOString().slice(0, 10),
    };
    persistOrders([order, ...orders]);
    setTab('kanban');
  };

  const handleCopyQuote = () => {
    navigator.clipboard.writeText(quoteMessage);
    setCopiedQuote(true);
    setTimeout(() => setCopiedQuote(false), 2000);
  };

  const handleAddClient = (e) => {
    e.preventDefault();
    if (!newClient.name.trim()) return;
    persistClients([
      {
        id: `cli-${Date.now()}`,
        name: newClient.name.trim(),
        phone: newClient.phone.trim(),
        city: newClient.city.trim(),
        notes: newClient.notes.trim(),
      },
      ...clients,
    ]);
    setNewClient({ name: '', phone: '', city: '', notes: '' });
  };

  const filteredClients = clients.filter(
    (c) =>
      c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      c.city.toLowerCase().includes(clientSearch.toLowerCase()) ||
      c.phone.includes(clientSearch)
  );

  const visibleKanbanOrders =
    workshopFilter === 'all'
      ? orders
      : orders.filter((o) => (o.workshopStage || 'material') === workshopFilter);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center gap-3">
        <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
        Sprawdzanie sesji...
      </div>
    );
  }

  if (isSupabaseConfigured && !session) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-6">
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-12 h-12 rounded-xl bg-amber-600/20 border border-amber-500/40 flex items-center justify-center">
              <Hammer className="w-6 h-6 text-amber-500" />
            </div>
            <h1 className="font-bold tracking-tight text-2xl">
              LEVELON <span className="text-amber-500">OS</span>
            </h1>
            <p className="text-xs text-zinc-400">Zaloguj się, aby uzyskać dostęp do panelu</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Adres e-mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="karol@levelon.pl"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="text-xs text-zinc-400 block mb-1">Hasło</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {authError && (
              <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-zinc-950 font-semibold py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
            >
              {authSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              Zaloguj się
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col md:flex-row font-sans">
      <aside className="w-full md:w-64 bg-zinc-900/90 border-b md:border-b-0 md:border-r border-zinc-800 p-4 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2.5 mb-6 px-2">
            <div className="w-9 h-9 rounded-lg bg-amber-600/20 border border-amber-500/40 flex items-center justify-center">
              <Hammer className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <h1 className="font-bold tracking-tight text-lg leading-none">
                LEVELON <span className="text-amber-500">OS</span>
              </h1>
              <p className="text-[11px] text-zinc-400 mt-0.5">Schody • Stal • Drewno</p>
            </div>
          </div>

          <nav className="flex md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {[
              { id: 'dashboard', label: 'Pulpit', icon: LayoutDashboard },
              { id: 'calculator', label: 'Kalkulator', icon: Calculator },
              { id: 'kanban', label: 'Zlecenia', icon: Kanban },
              { id: 'clients', label: 'Klienci', icon: Users },
              ...(isOwner ? [{ id: 'roles', label: 'Użytkownicy', icon: ShieldCheck }] : []),
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                    active
                      ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30'
                      : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-4 pt-4 border-t border-zinc-800 space-y-3 hidden md:block px-2">
          <div className="flex items-center gap-2 text-xs">
            {syncStatus === 'saving' && (
              <>
                <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                <span className="text-zinc-400">Zapisywanie...</span>
              </>
            )}
            {syncStatus === 'cloud' && (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Supabase Online</span>
              </>
            )}
            {syncStatus === 'local' && (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-400">Tryb lokalny (brak .env)</span>
              </>
            )}
            {syncStatus === 'error' && (
              <>
                <CloudOff className="w-3.5 h-3.5 text-red-400" />
                <span className="text-red-400">Błąd zapisu w chmurze</span>
              </>
            )}
          </div>

          {session && (
            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <p className="text-[11px] text-zinc-400 truncate" title={session.user.email}>
                {session.user.email}
              </p>
              <p className="text-[10px] text-amber-400/90">
                {roleLoading ? 'Ładowanie roli...' : `Rola: ${ROLE_LABELS[userRole] || 'Podgląd'}`}
              </p>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 text-xs text-zinc-300 hover:text-red-400 bg-zinc-950/60 hover:bg-red-500/10 border border-zinc-800 hover:border-red-500/30 rounded-lg py-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" /> Wyloguj
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto max-w-7xl w-full mx-auto">
        {loading ? (
          <div className="h-64 flex items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
            Ładowanie danych Levelon OS...
          </div>
        ) : (
          <>
            {tab === 'dashboard' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Pulpit operacyjny</h2>
                    <p className="text-sm text-zinc-400">
                      Status warsztatu, produkcja stopni dla wspólnika i decyzje.
                    </p>
                  </div>
                  <div className="text-xs text-zinc-500">
                    Zlecenia w bazie:{' '}
                    <span className="text-zinc-200 font-medium">{orders.length}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
                    <p className="text-xs text-zinc-400 uppercase tracking-wider">Wartość w toku</p>
                    <p className="text-2xl font-bold text-amber-400 mt-1">
                      {totalPipeline.toLocaleString('pl-PL')} zł
                    </p>
                    <p className="text-xs text-zinc-500 mt-2">Wyceny, pomiary i produkcja</p>
                  </div>

                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
                    <p className="text-xs text-zinc-400 uppercase tracking-wider">
                      Aktywne na warsztacie
                    </p>
                    <p className="text-2xl font-bold text-zinc-100 mt-1">{activeCount} szt.</p>
                    <p className="text-xs text-zinc-500 mt-2">Rozbite poniżej na 5 etapów</p>
                  </div>

                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
                    <p className="text-xs text-zinc-400 uppercase tracking-wider">Baza klientów</p>
                    <p className="text-2xl font-bold text-emerald-400 mt-1">{clients.length}</p>
                    <p className="text-xs text-zinc-500 mt-2">Zsynchronizowane z CRM</p>
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base">
                        Aktywne na warsztacie — rozbicie etapów
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Kliknij etap, aby przejść do zleceń i przefiltrować warsztat.
                      </p>
                    </div>
                    <span className="text-xs text-zinc-400">
                      Rola:{' '}
                      <strong className="text-amber-400">
                        {ROLE_LABELS[userRole] || 'Podgląd'}
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {WORKSHOP_STAGES.map((ws) => {
                      const count = activeOrders.filter(
                        (o) => (o.workshopStage || 'material') === ws.id
                      ).length;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            setWorkshopFilter(ws.id);
                            setTab('kanban');
                          }}
                          className="text-left bg-zinc-950/70 hover:bg-zinc-950 border border-zinc-800 hover:border-amber-500/40 rounded-xl p-3.5 transition space-y-2"
                        >
                          <span
                            className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border ${ws.badge}`}
                          >
                            {ws.short}
                          </span>
                          <p className="text-2xl font-bold text-zinc-100">{count}</p>
                          <p className="text-xs text-zinc-400 leading-snug">{ws.label}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="font-semibold text-base">Produkcja stopni (panel wspólnika)</h3>
                    <p className="text-xs text-zinc-400">
                      {canEditWorkshop
                        ? 'Edycja etapu stopni i statusu warsztatowego dostępna dla Ciebie i wspólnika.'
                        : 'Tylko podgląd — edycja należy do właściciela i wspólnika.'}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {activeOrders.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-zinc-950/70 border border-zinc-800 rounded-xl p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-100 truncate">
                            {order.client}{' '}
                            <span className="text-zinc-500 font-normal">• {order.location}</span>
                          </p>
                          <p className="text-xs text-zinc-400 truncate">{order.title}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            disabled={!canEditWorkshop}
                            value={order.stepsStage || 'tartak'}
                            onChange={(e) => updateOrderStepsStage(order.id, e.target.value)}
                            className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 disabled:opacity-50"
                          >
                            {STEP_PRODUCTION_STAGES.map((st) => (
                              <option key={st.id} value={st.id}>
                                Stopnie: {st.label}
                              </option>
                            ))}
                          </select>

                          <select
                            disabled={!canEditWorkshop}
                            value={order.workshopStage || 'material'}
                            onChange={(e) => updateOrderWorkshopStage(order.id, e.target.value)}
                            className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-amber-300 disabled:opacity-50"
                          >
                            {WORKSHOP_STAGES.map((ws) => (
                              <option key={ws.id} value={ws.id}>
                                Warsztat: {ws.short}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
                  <div>
                    <h3 className="font-semibold text-base">Decyzje — co i jak się dzieje</h3>
                    <p className="text-xs text-zinc-400">
                      {canManageDecisions
                        ? 'Notatki decyzyjne dla ekipy i wspólnika (priorytety, malarnia, montaż).'
                        : 'Widok decyzji właściciela (tylko do odczytu).'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {activeOrders.map((order) => (
                      <div
                        key={`dec-${order.id}`}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 bg-zinc-950/60 border border-zinc-800/80 rounded-lg p-3"
                      >
                        <span className="text-xs font-medium text-zinc-200 sm:w-48 shrink-0 truncate">
                          {order.client}
                        </span>
                        <input
                          type="text"
                          disabled={!canManageDecisions}
                          value={order.decisionNote || ''}
                          onChange={(e) => updateOrderDecisionNote(order.id, e.target.value)}
                          placeholder={
                            canManageDecisions
                              ? 'Wpisz decyzję (np. najpierw spawamy Tarnów)...'
                              : 'Brak notatki decyzyjnej'
                          }
                          className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 disabled:opacity-60 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <TrendingUp className="w-4 h-4 text-amber-500" />
                      Realizacja celu miesięcznego ({monthlyGoal.toLocaleString('pl-PL')} zł)
                    </div>
                    <span className="text-sm font-bold text-amber-400">{goalPercent}%</span>
                  </div>
                  <div className="h-2.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-600 to-emerald-500 transition-all duration-500"
                      style={{ width: `${goalPercent}%` }}
                    />
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
                  <h3 className="font-semibold mb-4">Pilne zadania</h3>
                  <form onSubmit={handleAddTask} className="flex gap-2 mb-4">
                    <input
                      type="text"
                      value={newTaskText}
                      onChange={(e) => setNewTaskText(e.target.value)}
                      placeholder="Dodaj zadanie (np. zamówić profil 100x100)..."
                      className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      className="bg-amber-600 hover:bg-amber-500 text-zinc-950 font-semibold px-4 py-2 rounded-lg text-sm flex items-center gap-1.5 transition"
                    >
                      <Plus className="w-4 h-4" /> Dodaj
                    </button>
                  </form>

                  <div className="space-y-2">
                    {tasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-3 bg-zinc-950/60 border border-zinc-800/80 px-3 py-2.5 rounded-lg"
                      >
                        <button
                          onClick={() => toggleTask(task.id)}
                          className="flex items-center gap-2.5 text-left flex-1 text-sm"
                        >
                          {task.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-zinc-500 shrink-0" />
                          )}
                          <span
                            className={
                              task.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                            }
                          >
                            {task.text}
                          </span>
                        </button>
                        <button
                          onClick={() => deleteTask(task.id)}
                          className="text-zinc-500 hover:text-red-400 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'calculator' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">Kalkulator wycen</h2>
                  <p className="text-sm text-zinc-400">
                    Wymiary miejsca na schody, wybór balustrady i warianty stopni.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Klient / Inwestycja</label>
                      <input
                        type="text"
                        value={calc.clientName}
                        onChange={(e) => setCalc({ ...calc, clientName: e.target.value })}
                        placeholder="np. Jan Kowalski (Tarnów)"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                          Wymiary miejsca na schody
                        </span>
                        <button
                          type="button"
                          onClick={() => setCalc({ ...calc, steps: geometry.suggestedSteps })}
                          className="text-[11px] text-amber-400 hover:text-amber-300 underline underline-offset-2"
                        >
                          Sugerowane stopnie: {geometry.suggestedSteps}
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs text-zinc-400 block mb-1">
                            Wys. podłoga–podłoga (cm)
                          </label>
                          <input
                            type="number"
                            min="150"
                            max="500"
                            value={calc.floorHeightCm}
                            onChange={(e) =>
                              setCalc({ ...calc, floorHeightCm: Number(e.target.value) })
                            }
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-zinc-400 block mb-1">Szerokość (cm)</label>
                          <input
                            type="number"
                            min="50"
                            max="400"
                            value={calc.openingWidthCm}
                            onChange={(e) =>
                              setCalc({ ...calc, openingWidthCm: Number(e.target.value) })
                            }
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-zinc-400 block mb-1">Długość (cm)</label>
                          <input
                            type="number"
                            min="100"
                            max="900"
                            value={calc.openingLengthCm}
                            onChange={(e) =>
                              setCalc({ ...calc, openingLengthCm: Number(e.target.value) })
                            }
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 pt-1 border-t border-zinc-800/80">
                        <span>
                          Wys. stopnia:{' '}
                          <strong
                            className={
                              geometry.isRiserSteep ? 'text-amber-400' : 'text-emerald-400'
                            }
                          >
                            {geometry.riserCm.toFixed(1)} cm
                          </strong>
                        </span>
                        {geometry.needsTurn && (
                          <span className="text-amber-400">Krótki otwór — rozważ zabieg</span>
                        )}
                        {geometry.isNarrow && (
                          <span className="text-amber-400">Wąski bieg — sprawdź balustradę</span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-zinc-400 block mb-1">Typ konstrukcji</label>
                        <select
                          value={calc.structure}
                          onChange={(e) => setCalc({ ...calc, structure: e.target.value })}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
                        >
                          <option value="centralna">Belka centralna</option>
                          <option value="zygzak">Blacha zygzak</option>
                          <option value="policzkowa">Policzkowe</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-xs text-zinc-400 block mb-1">
                          Gatunek drewna (tryb pojedynczy)
                        </label>
                        <select
                          value={calc.wood}
                          disabled={calc.woodMode === 'compare_all'}
                          onChange={(e) => setCalc({ ...calc, wood: e.target.value })}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-500 disabled:opacity-50"
                        >
                          {WOOD_OPTIONS.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-zinc-400 block mb-1.5">
                          Tryb wyceny stopni
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'single', label: 'Jeden gatunek' },
                            { id: 'compare_all', label: 'Wszystkie 3 (porównanie)' },
                          ].map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setCalc({ ...calc, woodMode: m.id })}
                              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                                calc.woodMode === m.id
                                  ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-zinc-400 block mb-1.5">Balustrada</label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'steel', label: 'Stalowa' },
                            { id: 'glass', label: 'Szklana' },
                            { id: 'none', label: 'Brak' },
                          ].map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setCalc({ ...calc, balustradeType: b.id })}
                              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                                calc.balustradeType === b.id
                                  ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {b.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="text-xs text-zinc-400 block mb-1">Stopnie (szt.)</label>
                        <input
                          type="number"
                          min="1"
                          value={calc.steps}
                          onChange={(e) => setCalc({ ...calc, steps: Number(e.target.value) })}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-zinc-400 block mb-1">Balustrada (mb)</label>
                        <input
                          type="number"
                          min="0"
                          disabled={calc.balustradeType === 'none'}
                          value={calc.balustradeMeters}
                          onChange={(e) =>
                            setCalc({ ...calc, balustradeMeters: Number(e.target.value) })
                          }
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-zinc-400 block mb-1">Dojazd (km)</label>
                        <input
                          type="number"
                          min="0"
                          value={calc.distanceKm}
                          onChange={(e) => setCalc({ ...calc, distanceKm: Number(e.target.value) })}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-zinc-400 block mb-1">Marża (%)</label>
                        <input
                          type="number"
                          min="0"
                          value={calc.marginPercent}
                          onChange={(e) =>
                            setCalc({ ...calc, marginPercent: Number(e.target.value) })
                          }
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1">
                      {[8, 23].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setCalc({ ...calc, vatRate: rate })}
                          className={`px-4 py-1.5 rounded-lg text-xs font-semibold border transition ${
                            calc.vatRate === rate
                              ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          VAT {rate}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4">
                    <div>
                      {calc.woodMode === 'compare_all' ? (
                        <div className="space-y-2 mb-4 pb-4 border-b border-zinc-800">
                          {quoteVariants.map((v) => (
                            <div
                              key={v.id}
                              className="flex items-center justify-between bg-zinc-950/70 border border-zinc-800/80 rounded-lg px-3 py-2"
                            >
                              <span className="text-xs font-medium text-zinc-200">{v.label}</span>
                              <div className="text-right">
                                <p className="text-sm font-bold text-amber-400">
                                  {v.brutto.toLocaleString('pl-PL')} zł brutto
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                  {v.netto.toLocaleString('pl-PL')} zł netto
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-4 mb-4 pb-4 border-b border-zinc-800">
                          <div>
                            <p className="text-xs text-zinc-400">Netto ({quote.label})</p>
                            <p className="text-2xl font-bold text-zinc-100">
                              {quote.netto.toLocaleString('pl-PL')} zł
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-zinc-400">Brutto ({calc.vatRate}% VAT)</p>
                            <p className="text-2xl font-bold text-amber-400">
                              {quote.brutto.toLocaleString('pl-PL')} zł
                            </p>
                          </div>
                        </div>
                      )}

                      <p className="text-xs text-zinc-400 mb-1.5">Gotowa wiadomość:</p>
                      <textarea
                        readOnly
                        value={quoteMessage}
                        rows={10}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-xs text-zinc-300 leading-relaxed focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={handleCopyQuote}
                        className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 px-4 py-2.5 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition"
                      >
                        {copiedQuote ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" /> Skopiowano
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" /> Kopiuj wiadomość
                          </>
                        )}
                      </button>
                      <button
                        onClick={handleSaveQuoteToKanban}
                        className="flex-1 bg-amber-600 hover:bg-amber-500 text-zinc-950 px-4 py-2.5 rounded-lg text-sm font-semibold transition"
                      >
                        Wrzuć na Kanban
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'kanban' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Tablica zleceń</h2>
                    <p className="text-sm text-zinc-400">
                      Przesuwaj zlecenia między etapami i pilnuj statusów warsztatowych.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWorkshopFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                        workshopFilter === 'all'
                          ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Wszystkie
                    </button>
                    {WORKSHOP_STAGES.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => setWorkshopFilter(ws.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                          workshopFilter === ws.id
                            ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {ws.short}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={handleAddOrder}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2"
                >
                  <input
                    type="text"
                    placeholder="Klient"
                    value={newOrder.client}
                    onChange={(e) => setNewOrder({ ...newOrder, client: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Miasto"
                    value={newOrder.location}
                    onChange={(e) => setNewOrder({ ...newOrder, location: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Zakres (np. schody dąb)"
                    value={newOrder.title}
                    onChange={(e) => setNewOrder({ ...newOrder, title: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Kwota (zł)"
                    value={newOrder.value}
                    onChange={(e) => setNewOrder({ ...newOrder, value: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="bg-amber-600 hover:bg-amber-500 text-zinc-950 font-semibold rounded-lg px-4 py-2 text-sm flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Dodaj
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  {STAGES.map((stage, stageIdx) => {
                    const stageOrders = visibleKanbanOrders.filter((o) => o.stage === stage.id);
                    return (
                      <div
                        key={stage.id}
                        className={`bg-zinc-900/70 border border-zinc-800 border-t-2 ${stage.color} rounded-xl p-3 flex flex-col gap-2.5 min-h-[260px]`}
                      >
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                            {stage.label}
                          </span>
                          <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full">
                            {stageOrders.length}
                          </span>
                        </div>

                        {stageOrders.map((order) => {
                          const ws =
                            WORKSHOP_STAGES.find(
                              (w) => w.id === (order.workshopStage || 'material')
                            ) || WORKSHOP_STAGES[0];
                          return (
                            <div
                              key={order.id}
                              className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-semibold text-zinc-100 leading-tight">
                                  {order.client}
                                </p>
                                {canManageDecisions && (
                                  <button
                                    onClick={() => deleteOrder(order.id)}
                                    className="text-zinc-600 hover:text-red-400"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <p className="text-xs text-zinc-400">{order.title}</p>
                              <span
                                className={`inline-block text-[10px] font-medium px-2 py-0.5 rounded-full border ${ws.badge}`}
                              >
                                {ws.short}
                              </span>
                              {order.decisionNote && (
                                <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1">
                                  {order.decisionNote}
                                </p>
                              )}
                              <div className="flex items-center justify-between text-xs pt-1 border-t border-zinc-800/80">
                                <span className="text-amber-400 font-semibold">
                                  {Number(order.value).toLocaleString('pl-PL')} zł
                                </span>
                                <span className="text-zinc-500">{order.location}</span>
                              </div>
                              <div className="flex justify-between pt-1">
                                <button
                                  disabled={stageIdx === 0}
                                  onClick={() => moveOrder(order.id, -1)}
                                  className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 disabled:opacity-30"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  disabled={stageIdx === STAGES.length - 1}
                                  onClick={() => moveOrder(order.id, 1)}
                                  className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 disabled:opacity-30"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'clients' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Klienci (CRM)</h2>
                    <p className="text-sm text-zinc-400">Kontakty i notatki z inwestycji.</p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Szukaj klienta..."
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <form
                  onSubmit={handleAddClient}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2"
                >
                  <input
                    type="text"
                    placeholder="Imię i nazwisko"
                    value={newClient.name}
                    onChange={(e) => setNewClient({ ...newClient, name: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Telefon"
                    value={newClient.phone}
                    onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Miasto"
                    value={newClient.city}
                    onChange={(e) => setNewClient({ ...newClient, city: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Notatka"
                    value={newClient.notes}
                    onChange={(e) => setNewClient({ ...newClient, notes: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="bg-amber-600 hover:bg-amber-500 text-zinc-950 font-semibold rounded-lg px-4 py-2 text-sm flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Dodaj
                  </button>
                </form>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-zinc-950/60 text-zinc-400 text-xs uppercase border-b border-zinc-800">
                      <tr>
                        <th className="px-4 py-3">Klient</th>
                        <th className="px-4 py-3">Telefon</th>
                        <th className="px-4 py-3">Miasto</th>
                        <th className="px-4 py-3">Notatki</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {filteredClients.map((client) => (
                        <tr key={client.id} className="hover:bg-zinc-800/30">
                          <td className="px-4 py-3 font-medium text-zinc-100">{client.name}</td>
                          <td className="px-4 py-3 text-amber-400">{client.phone || '—'}</td>
                          <td className="px-4 py-3 text-zinc-300">{client.city || '—'}</td>
                          <td className="px-4 py-3 text-zinc-400">{client.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'roles' && isOwner && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">Użytkownicy i role</h2>
                  <p className="text-sm text-zinc-400">
                    Zarządzanie uprawnieniami w tabeli <code className="text-zinc-200">user_roles</code>{' '}
                    bez ponownego wdrażania na Vercel.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveRole}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-2"
                >
                  <input
                    type="email"
                    required
                    placeholder="Adres e-mail (jak w Auth)"
                    value={newRoleForm.email}
                    onChange={(e) => setNewRoleForm({ ...newRoleForm, email: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Nazwa (np. Wspólnik)"
                    value={newRoleForm.displayName}
                    onChange={(e) =>
                      setNewRoleForm({ ...newRoleForm, displayName: e.target.value })
                    }
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  />
                  <select
                    value={newRoleForm.role}
                    onChange={(e) => setNewRoleForm({ ...newRoleForm, role: e.target.value })}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="owner">owner (Właściciel)</option>
                    <option value="partner">partner (Wspólnik)</option>
                    <option value="viewer">viewer (Podgląd)</option>
                  </select>
                  <button
                    type="submit"
                    className="bg-amber-600 hover:bg-amber-500 text-zinc-950 font-semibold rounded-lg px-4 py-2 text-sm flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Zapisz rolę
                  </button>
                </form>

                {rolesMessage && (
                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                    {rolesMessage}
                  </p>
                )}

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-zinc-950/60 text-zinc-400 text-xs uppercase border-b border-zinc-800">
                      <tr>
                        <th className="px-4 py-3">E-mail</th>
                        <th className="px-4 py-3">Nazwa</th>
                        <th className="px-4 py-3">Rola</th>
                        <th className="px-4 py-3 text-right">Akcje</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {rolesList.map((row) => (
                        <tr key={row.id || row.email} className="hover:bg-zinc-800/30">
                          <td className="px-4 py-3 font-medium text-zinc-100">{row.email}</td>
                          <td className="px-4 py-3 text-zinc-400">{row.display_name || '—'}</td>
                          <td className="px-4 py-3">
                            <select
                              value={row.role}
                              onChange={(e) => handleUpdateRole(row.email, e.target.value)}
                              className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-amber-300"
                            >
                              <option value="owner">owner</option>
                              <option value="partner">partner</option>
                              <option value="viewer">viewer</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteRole(row.email)}
                              className="text-zinc-500 hover:text-red-400 transition"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}