import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  ROLES,
  ROLE_LABELS,
  canManageUsers,
  canEditPriceList,
  canSetPrice,
  canViewFinance,
  canEditStage,
  computeSixWeekClock,
  isOrderDone,
  DONE_STAGE,
  PLACEHOLDER_CLIENT,
  normalizeRole,
} from './lib/workflow';
import { OrdersBoardView } from './components/OrdersBoardView';
import { OrderDetailDrawer } from './components/OrderDetailDrawer';
import { StairCalculatorView } from './components/StairCalculatorView';
import { FinanceView } from './components/FinanceView';
import { BackupCard } from './components/BackupCard';
import { ChangePassword } from './components/ChangePassword';
import { makeThumbnail, shrinkImage, thumbPath } from './lib/images';
import { categoryLabel, formatMoney } from './lib/finance';

// Miniaturka jest dodatkiem: gdy się nie uda, plik i tak jest zapisany.
async function uploadThumbnail(storagePath, file) {
  const thumb = await makeThumbnail(file);
  if (!thumb) return;
  await supabase.storage
    .from('levelon-media')
    .upload(thumbPath(storagePath), thumb, { contentType: 'image/jpeg' });
}

// Podmień te dwa komponenty na swoje z wcześniejszego App.jsx (np. DashboardView, StairCalculatorView)
function DashboardFallback({ orders, tracksByOrderId, onOpenOrder, onGoToCalculator }) {
  const overdueOrUrgent = useMemo(() => {
    return orders
      .map((o) => ({ order: o, clock: computeSixWeekClock(o) }))
      .filter((x) => x.clock.active)
      .sort((a, b) => (a.clock.daysRemaining ?? 999) - (b.clock.daysRemaining ?? 999))
      .slice(0, 6);
  }, [orders]);

  const activeOrders = useMemo(() => orders.filter((o) => !isOrderDone(o)), [orders]);

  const activeProductionCount = useMemo(() => {
    return activeOrders.filter((o) => (tracksByOrderId[o.id] || []).some((t) => t.status === 'w_trakcie'))
      .length;
  }, [activeOrders, tracksByOrderId]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="text-xs text-zinc-400">Zamówienia w realizacji</div>
          <div className="text-2xl font-bold text-zinc-100 mt-1">{activeOrders.length}</div>
          <div className="text-[11px] text-zinc-500">Zrealizowane: {orders.length - activeOrders.length}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="text-xs text-zinc-400">W trakcie produkcji (tory)</div>
          <div className="text-2xl font-bold text-brand-400 mt-1">{activeProductionCount}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-zinc-400">Szybka wycena</div>
            <div className="text-sm font-semibold text-zinc-100 mt-1">Kalkulator schodów</div>
          </div>
          <button
            type="button"
            onClick={onGoToCalculator}
            className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-3 py-1.5 text-xs"
          >
            Otwórz
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
        <h2 className="text-sm font-bold text-zinc-100">Zegar 6 tygodni — najbliższe terminy</h2>
        <div className="divide-y divide-zinc-800 text-xs">
          {overdueOrUrgent.map(({ order, clock }) => (
            <button
              key={order.id}
              type="button"
              onClick={() => onOpenOrder(order.id)}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-950/60 px-2 rounded"
            >
              <div>
                <span className="font-mono text-brand-400 mr-2">{order.order_number}</span>
                <span className="text-zinc-100 font-medium">{order.client_name}</span>
                <span className="text-zinc-400 ml-2">· {order.city}</span>
              </div>
              <span className={clock.isOverdue ? 'text-red-300 font-semibold' : 'text-brand-200'}>
                {clock.label}
              </span>
            </button>
          ))}
          {overdueOrUrgent.length === 0 && (
            <div className="py-3 text-zinc-500">Brak aktywnych zegarów 6 tygodni.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function CalculatorFallback({ initialDraft, onSendToOrders }) {
  const [netAmount, setNetAmount] = useState(initialDraft?.quote_amount_net || '24000');
  const [structureType, setStructureType] = useState(
    initialDraft?.structure_type || 'Schody na belce centralnej (dąb)'
  );
  const [notes, setNotes] = useState(initialDraft?.scope_summary || '');

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-zinc-100">Kalkulator wyceny (podmień na swój moduł)</h2>
        <span className="text-[11px] text-zinc-400">Dostępne dla wszystkich ról</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-zinc-400">Rodzaj konstrukcji</span>
          <input
            value={structureType}
            onChange={(e) => setStructureType(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
          />
        </label>
        <label className="space-y-1">
          <span className="text-zinc-400">Kwota netto (PLN)</span>
          <input
            type="number"
            value={netAmount}
            onChange={(e) => setNetAmount(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
          />
        </label>
      </div>
      <label className="block space-y-1 text-xs">
        <span className="text-zinc-400">Założenia / uwagi do wyceny</span>
        <textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
        />
      </label>
      <button
        type="button"
        onClick={() =>
          onSendToOrders({
            structure_type: structureType,
            quote_amount_net: Number(netAmount) || null,
            scope_summary: notes,
          })
        }
        className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-2 text-xs"
      >
        Utwórz zamówienie z tej wyceny
      </button>
    </div>
  );
}

const STAGE_FIELDS = {
  wycena: [
    'client_name',
    'client_phone',
    'client_email',
    'structure_type',
    'city',
    'address',
    'quote_amount_net',
    'installation_week',
    'scope_summary',
    'initial_notes',
  ],
  oczekuje_na_akceptacje: ['quote_amount_net', 'quote_status'],
  pomiary: ['measurement_notes'],
  projektowanie: [],
  zamowienie_materialow: [],
  produkcja: [],
  malarnia: [],
  montaz: ['installation_week', 'installation_date'],
};

export default function App() {
  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 text-sm">
        Brak konfiguracji Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
      </div>
    );
  }

  const [session, setSession] = useState(null);
  const [roleInfo, setRoleInfo] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  // 4 główne zakładki aplikacji
  const [topTab, setTopTab] = useState('pulpit'); // 'pulpit' | 'zamowienia' | 'kalkulator' | 'uzytkownicy'
  const [toast, setToast] = useState('');

  const [orders, setOrders] = useState([]);
  const [tracksByOrderId, setTracksByOrderId] = useState({});
  const [users, setUsers] = useState([]);

  const [activeOrderId, setActiveOrderId] = useState(null);
  const [projectVersions, setProjectVersions] = useState([]);
  const [materials, setMaterials] = useState([]);
  // koszty trzymamy razem z numerem zamówienia, żeby nie pokazać kwot od poprzedniego
  const [orderCosts, setOrderCosts] = useState({ orderId: null, items: [], error: '' });
  const [costsVersion, setCostsVersion] = useState(0); // odświeża zakładkę Finanse po zmianach w karcie
  const [comments, setComments] = useState([]);
  const [history, setHistory] = useState([]);
  const [scheduleChanges, setScheduleChanges] = useState([]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }, []);

  const currentRole = normalizeRole(roleInfo?.role);

  const loadRole = useCallback(async (user) => {
    if (!user) {
      setRoleInfo(null);
      return;
    }
    const { data, error } = await supabase
      .from('user_roles')
      .select('user_id, email, role, is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !data || !data.is_active) {
      setRoleInfo(null);
      setAuthError('Konto nie ma przypisanej aktywnej roli w public.user_roles.');
      return;
    }
    setAuthError('');
    setRoleInfo(data);
  }, []);

  const loadBoardData = useCallback(
    async (roleValue) => {
      if (!roleValue) return;
      const [ordersRes, tracksRes] = await Promise.all([
        supabase.from('zamowienia').select('*').order('updated_at', { ascending: false }),
        supabase.from('produkcja_etapy').select('*'),
      ]);

      if (!ordersRes.error) setOrders(ordersRes.data || []);

      const grouped = {};
      for (const row of tracksRes.data || []) {
        if (!grouped[row.zamowienie_id]) grouped[row.zamowienie_id] = [];
        grouped[row.zamowienie_id].push(row);
      }
      setTracksByOrderId(grouped);

      if (roleValue === ROLES.ADMIN) {
        const usersRes = await supabase
          .from('user_roles')
          .select('user_id, email, role, is_active')
          .order('email', { ascending: true });
        setUsers(usersRes.data || []);
      } else {
        setUsers([]);
      }
    },
    []
  );

  const loadOrderDetails = useCallback(async (orderId) => {
    if (!orderId) return;
    const [versionsRes, materialsRes, commentsRes, historyRes, scheduleRes, costsRes] =
      await Promise.all([
        supabase.from('wersje_projektu').select('*').eq('zamowienie_id', orderId).order('version_no', { ascending: false }),
        supabase.from('materialy_zamowienia').select('*').eq('zamowienie_id', orderId).order('planned_delivery_date', { ascending: true }),
        supabase.from('komentarze_etapu').select('*').eq('zamowienie_id', orderId).order('created_at', { ascending: true }),
        supabase.from('historia_zmian').select('*').eq('zamowienie_id', orderId).order('created_at', { ascending: false }),
        supabase.from('zmiany_terminow').select('*').eq('zamowienie_id', orderId).order('created_at', { ascending: false }),
        supabase.from('koszty').select('*').eq('zamowienie_id', orderId).order('cost_date', { ascending: false }).order('created_at', { ascending: false }),
      ]);
    setOrderCosts({ orderId, items: costsRes.data || [], error: costsRes.error?.message || '' });
    setProjectVersions(versionsRes.data || []);
    setMaterials(materialsRes.data || []);
    setComments(commentsRes.data || []);
    setHistory(historyRes.data || []);
    setScheduleChanges(scheduleRes.data || []);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadRole(data.session?.user);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(async (_e, nextSession) => {
      setSession(nextSession);
      await loadRole(nextSession?.user);
      setAuthLoading(false);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadRole]);

  useEffect(() => {
    if (currentRole) loadBoardData(currentRole);
  }, [currentRole, loadBoardData]);

  useEffect(() => {
    if (activeOrderId) loadOrderDetails(activeOrderId);
  }, [activeOrderId, loadOrderDetails]);

  useEffect(() => {
    if (
      (topTab === 'uzytkownicy' && !canManageUsers(currentRole)) ||
      (topTab === 'finanse' && !canViewFinance(currentRole))
    ) {
      setTopTab('pulpit');
    }
  }, [topTab, currentRole]);

  const usersById = useMemo(
    () => Object.fromEntries(users.map((u) => [u.user_id, u.email])),
    [users]
  );
  const activeOrder = useMemo(
    () => orders.find((o) => o.id === activeOrderId) || null,
    [orders, activeOrderId]
  );
  const activeOrderTracks = useMemo(
    () => (activeOrderId ? tracksByOrderId[activeOrderId] || [] : []),
    [activeOrderId, tracksByOrderId]
  );

  async function handleLogin(email, password) {
    setAuthLoading(true);
    setAuthError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    setActiveOrderId(null);
    await supabase.auth.signOut();
  }

  async function handleCreateOrder(draft) {
    const orderNumber = `LVL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const { data, error } = await supabase
      .from('zamowienia')
      .insert({
        ...draft,
        order_number: orderNumber,
        created_by: session.user.id,
        responsible_user_id: session.user.id,
      })
      .select()
      .single();
    if (error) {
      showToast(`Błąd tworzenia zamówienia: ${error.message}`);
      return false;
    }
    showToast(`Utworzono zamówienie ${data.order_number}.`);
    await loadBoardData(currentRole);
    setActiveOrderId(data.id);
    return true;
  }

  async function handleAdvanceStage(orderId, fromStage, toStage) {
    const patch = { current_stage: toStage };
    let message = 'Przeniesiono do następnego etapu.';
    if (toStage === DONE_STAGE) {
      Object.assign(patch, { stage_status: 'gotowe', completed_at: new Date().toISOString() });
      message = 'Realizacja zakończona. Zamówienie jest w folderze Zrealizowane.';
    } else if (fromStage === DONE_STAGE) {
      Object.assign(patch, { stage_status: 'w_toku', completed_at: null });
      message = 'Przywrócono do montażu.';
    }
    const { data, error } = await supabase
      .from('zamowienia')
      .update(patch)
      .eq('id', orderId)
      .eq('current_stage', fromStage)
      .select('id');
    if (error) return showToast(`Błąd zmiany etapu: ${error.message}`);
    if (!data?.length) return showToast('Nie zmieniono etapu — brak uprawnień albo ktoś zmienił go wcześniej.');
    const { error: histError } = await supabase.from('historia_zmian').insert({
      zamowienie_id: orderId,
      stage_key: fromStage,
      field_name: 'current_stage',
      old_value: fromStage,
      new_value: toStage,
      changed_by: session.user.id,
      changed_by_email: session.user.email,
    });
    showToast(histError ? `Etap zmieniony, ale bez wpisu w historii: ${histError.message}` : message);
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleOpenProjectFile(storagePath) {
    // okno otwieramy od razu, inaczej telefon zablokuje je jako wyskakujące
    const win = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('levelon-media').createSignedUrl(storagePath, 300);
    if (error) {
      win?.close();
      return showToast(`Nie można otworzyć pliku: ${error.message}`);
    }
    if (win) win.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  }

  async function handleCreateFromCalculator(draft) {
    const { data, error } = await supabase
      .from('zamowienia')
      .insert({
        ...draft,
        client_name: PLACEHOLDER_CLIENT,
        city: '',
        address: '',
        current_stage: 'wycena',
        stage_status: 'w_toku',
        quote_status: 'robocza',
        order_number: `LVL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        created_by: session.user.id,
        responsible_user_id: session.user.id,
      })
      .select()
      .single();
    if (error) return showToast(`Błąd dodawania wyceny: ${error.message}`);
    await loadBoardData(currentRole);
    setTopTab('zamowienia');
    showToast(`Dodano ${data.order_number} — uzupełnij dane albo usuń.`);
  }

  async function handleDeleteOrder(order) {
    if (!window.confirm(`Usunąć zamówienie ${order.order_number}? Tego nie da się cofnąć.`)) return;
    const { data, error } = await supabase.from('zamowienia').delete().eq('id', order.id).select('id');
    if (error) return showToast(`Błąd usuwania: ${error.message}`);
    if (!data?.length) return showToast('Nie usunięto — baza nie daje takiego uprawnienia.');
    setActiveOrderId(null);
    showToast('Usunięto zamówienie.');
    await loadBoardData(currentRole);
  }

  async function handleListFiles(orderId) {
    const { data, error } = await supabase.storage
      .from('levelon-media')
      .list(`${orderId}/files`, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) {
      showToast(`Błąd listy plików: ${error.message}`);
      return [];
    }
    return data.map((f) => ({
      path: `${orderId}/files/${f.name}`,
      name: f.name.replace(/^\d+_/, ''),
    }));
  }

  async function handleDeleteFile(storagePath, name) {
    if (!window.confirm(`Usunąć plik „${name}”? Tego nie da się cofnąć.`)) return false;
    const { data, error } = await supabase.storage
      .from('levelon-media')
      .remove([storagePath, thumbPath(storagePath)]);
    if (error || !data?.length) {
      showToast(error ? `Błąd usuwania: ${error.message}` : 'Nie usunięto — baza nie daje takiego uprawnienia.');
      return false;
    }
    showToast('Usunięto plik.');
    return true;
  }

  async function handleUploadFiles(orderId, files) {
    let before = 0;
    let after = 0;
    for (const [i, original] of files.entries()) {
      const file = await shrinkImage(original);
      before += original.size;
      after += file.size;
      // Storage nie przyjmuje polskich znaków w nazwie
      const safeName = file.name
        .replace(/ł/g, 'l')
        .replace(/Ł/g, 'L')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `${orderId}/files/${Date.now() + i}_${safeName}`;
      const { error } = await supabase.storage.from('levelon-media').upload(storagePath, file);
      if (error) return showToast(`Nie dodano ${original.name}: ${error.message}`);
      await uploadThumbnail(storagePath, file);
    }
    const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1).replace('.', ',');
    showToast(after < before * 0.8 ? `Dodano. Zdjęcia zmniejszone: ${mb(before)} → ${mb(after)} MB.` : 'Dodano pliki.');
  }

  async function handleSaveOrderStage(orderId, stageKey, prevOrder, nextForm) {
    // Kwotę zapisują tylko ci, którzy mogą ją zmieniać: biuro nie nadpisze jej nawet starą
    // wartością z formularza. Kto nie edytuje etapu (wspólnik w Wycenie), zapisuje samą kwotę.
    let fields = STAGE_FIELDS[stageKey] || [];
    if (!canSetPrice(currentRole)) fields = fields.filter((f) => f !== 'quote_amount_net');
    else if (!canEditStage(currentRole, stageKey)) fields = fields.filter((f) => f === 'quote_amount_net');
    const patch = {};
    const auditRows = [];
    for (const field of fields) {
      const oldVal = prevOrder[field] ?? '';
      const rawNew = nextForm[field] ?? '';
      const keepEmpty = ['client_phone', 'client_email', 'city', 'address'].includes(field);
      patch[field] =
        field === 'quote_amount_net' && rawNew !== ''
          ? Number(rawNew)
          : rawNew === '' && !keepEmpty
            ? null
            : rawNew;
      if (String(oldVal) !== String(rawNew)) {
        auditRows.push({
          zamowienie_id: orderId,
          stage_key: stageKey,
          field_name: field,
          old_value: String(oldVal),
          new_value: String(rawNew),
          changed_by: session.user.id,
          changed_by_email: session.user.email,
        });
      }
    }
    const { error } = await supabase.from('zamowienia').update(patch).eq('id', orderId);
    if (error) return showToast(`Błąd zapisu: ${error.message}`);
    if (auditRows.length > 0) await supabase.from('historia_zmian').insert(auditRows);
    showToast('Zapisano etap.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleAcceptQuote(orderId) {
    // zakończone zamówienie zostaje w folderze Zrealizowane
    const done = isOrderDone(orders.find((o) => o.id === orderId));
    const { error } = await supabase
      .from('zamowienia')
      .update({
        quote_status: 'zaakceptowana',
        quote_accepted_at: new Date().toISOString(),
        quote_accepted_by: session.user.id,
        ...(done ? {} : { current_stage: 'pomiary', stage_status: 'w_toku' }),
      })
      .eq('id', orderId);
    if (error) return showToast(`Błąd akceptacji wyceny: ${error.message}`);
    showToast('Wycena zaakceptowana.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleUpdateSchedule(orderId, scheduleType, oldValue, newValue, reason) {
    const patch =
      scheduleType === 'target_6w_deadline'
        ? { target_6w_deadline: newValue }
        : { installation_date: newValue };
    const { error } = await supabase.from('zamowienia').update(patch).eq('id', orderId);
    if (error) return showToast(`Błąd zmiany terminu: ${error.message}`);
    await supabase.from('zmiany_terminow').insert({
      zamowienie_id: orderId,
      schedule_type: scheduleType,
      old_value: oldValue || null,
      new_value: newValue,
      reason,
      changed_by: session.user.id,
      changed_by_email: session.user.email,
    });
    showToast('Zapisano nowy termin.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleUploadProjectVersion(orderId, versionNo, file, notes) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${orderId}/projects/v${versionNo}_${Date.now()}_${safeName}`;
    const { error: upErr } = await supabase.storage.from('levelon-media').upload(storagePath, file);
    if (upErr) return showToast(`Błąd uploadu: ${upErr.message}`);
    const { error: dbErr } = await supabase.from('wersje_projektu').insert({
      zamowienie_id: orderId,
      version_no: versionNo,
      file_name: file.name,
      storage_path: storagePath,
      notes: notes || null,
      created_by: session.user.id,
    });
    if (dbErr) return showToast(`Błąd zapisu pliku: ${dbErr.message}`);
    await uploadThumbnail(storagePath, file);
    await loadOrderDetails(orderId);
    showToast(`Dodano plik projektu (v${versionNo}).`);
    return true;
  }

  async function handleApproveProjectVersion(orderId) {
    const { error } = await supabase
      .from('zamowienia')
      .update({
        project_approved_internally_at: new Date().toISOString(),
        project_approved_internally_by: session.user.id,
      })
      .eq('id', orderId);
    if (error) return showToast(`Błąd zapisu: ${error.message}`);
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleSendProjectToClient(orderId) {
    const { error } = await supabase
      .from('zamowienia')
      .update({ project_sent_to_client_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) return showToast(`Błąd zapisu: ${error.message}`);
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleClientApproveProject(orderId) {
    const { error } = await supabase
      .from('zamowienia')
      .update({ project_client_approved_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) return showToast(`Błąd zapisu: ${error.message}`);
    showToast('Uruchomiono zegar 6 tygodni.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function insertCost(orderId, cost) {
    const { error } = await supabase.from('koszty').insert({ ...cost, zamowienie_id: orderId });
    if (!error) setCostsVersion((v) => v + 1);
    return error;
  }

  async function handleAddCost(orderId, cost) {
    const error = await insertCost(orderId, cost);
    if (error) {
      showToast(`Błąd zapisu kosztu: ${error.message}`);
      return false;
    }
    await loadOrderDetails(orderId);
    showToast('Zapisano koszt.');
    return true;
  }

  async function handleDeleteCost(cost) {
    const question = `Usunąć koszt ${formatMoney(Number(cost.amount_net))} netto (${categoryLabel(cost.category)})?`;
    if (!window.confirm(question)) return;
    const { data, error } = await supabase.from('koszty').delete().eq('id', cost.id).select('id');
    if (error) return showToast(`Błąd usuwania: ${error.message}`);
    if (!data?.length) return showToast('Nie usunięto — baza nie daje takiego uprawnienia.');
    setCostsVersion((v) => v + 1);
    await loadOrderDetails(cost.zamowienie_id);
    showToast('Usunięto koszt.');
  }

  async function handleAddMaterial(orderId, payload, cost) {
    const { data, error } = await supabase
      .from('materialy_zamowienia')
      .insert({ ...payload, zamowienie_id: orderId, updated_by: session.user.id })
      .select('id')
      .single();
    if (error) {
      showToast(`Błąd zapisu: ${error.message}`);
      return false;
    }
    const costError = cost ? await insertCost(orderId, { ...cost, material_id: data.id }) : null;
    await loadOrderDetails(orderId);
    if (costError) showToast(`Materiał dodany, ale koszt się nie zapisał: ${costError.message}`);
    return true;
  }

  async function handleUpdateMaterial(materialId, patch) {
    const { error } = await supabase
      .from('materialy_zamowienia')
      .update({ ...patch, updated_by: session.user.id, updated_at: new Date().toISOString() })
      .eq('id', materialId);
    if (error) return showToast(`Błąd zapisu: ${error.message}`);
    if (activeOrderId) await loadOrderDetails(activeOrderId);
  }

  async function handleSaveProductionTrack(orderId, trackKey, trackDraft) {
    const { error } = await supabase
      .from('produkcja_etapy')
      .update({
        status: trackDraft.status || 'oczekuje',
        responsible_user_id: trackDraft.responsible_user_id || null,
        started_at: trackDraft.started_at || null,
        finished_at: trackDraft.finished_at || null,
        target_date: trackDraft.target_date || null,
        coating_color: trackDraft.coating_color || null,
        coating_type: trackDraft.coating_type || null,
        notes: trackDraft.notes || null,
      })
      .eq('zamowienie_id', orderId)
      .eq('track', trackKey);
    if (error) return showToast(`Błąd zapisu ${trackKey}: ${error.message}`);
    showToast(`Zapisano ${trackKey}.`);
    await loadBoardData(currentRole);
  }

  async function handleAddComment(orderId, stageKey, body) {
    const { error } = await supabase.from('komentarze_etapu').insert({
      zamowienie_id: orderId,
      stage_key: stageKey,
      seq_no: 1,
      body,
      author_id: session.user.id,
      author_email: session.user.email,
    });
    if (error) return showToast(`Błąd komentarza: ${error.message}`);
    await loadOrderDetails(orderId);
  }

  async function handleDeleteComment(commentId) {
    const { error } = await supabase.from('komentarze_etapu').delete().eq('id', commentId);
    if (error) return showToast(`Błąd usuwania: ${error.message}`);
    if (activeOrderId) await loadOrderDetails(activeOrderId);
  }

  async function handleUpdateUserRole(userId, nextRole, nextActive) {
    const { error } = await supabase
      .from('user_roles')
      .update({ role: nextRole, is_active: nextActive })
      .eq('user_id', userId);
    if (error) return showToast(`Błąd zmiany roli: ${error.message}`);
    showToast('Zaktualizowano rolę.');
    await loadBoardData(currentRole);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-300 flex items-center justify-center text-sm">
        Ładowanie LEVELON OS...
      </div>
    );
  }

  if (!session || !currentRole) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <LoginForm onLogin={handleLogin} error={authError} loading={authLoading} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-3 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3">
          <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-md" />
          <span className="font-black sm:tracking-wider text-brand-500 text-sm sm:text-lg">LEVELON OS</span>
          <span className="text-xs px-1.5 sm:px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
            {ROLE_LABELS[currentRole] || currentRole}
          </span>
        </div>

        <nav className="order-last w-full flex flex-wrap items-center justify-between gap-1 sm:order-none sm:w-auto">
          {[
            { key: 'pulpit', label: 'Pulpit' },
            { key: 'zamowienia', label: 'Zamówienia' },
            { key: 'kalkulator', label: 'Kalkulator' },
            ...(canViewFinance(currentRole) ? [{ key: 'finanse', label: 'Finanse' }] : []),
            ...(canManageUsers(currentRole)
              ? [{ key: 'uzytkownicy', label: 'Użytkownicy' }]
              : []),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTopTab(tab.key)}
              className={`whitespace-nowrap px-1 min-[390px]:px-1.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium ${
                topTab === tab.key
                  ? 'bg-brand-500 text-zinc-950 font-semibold'
                  : 'text-zinc-300 hover:bg-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 text-xs">
          <span className="hidden md:inline text-zinc-400">{session.user.email}</span>
          <ChangePassword email={session.user.email} onChanged={() => showToast('Hasło zmienione.')} />
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-zinc-800 px-2 sm:px-2.5 py-1.5 text-zinc-300 hover:bg-zinc-900"
          >
            Wyloguj
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-[60] rounded-xl border border-brand-500/50 bg-zinc-900 px-4 py-2.5 text-xs text-brand-200 shadow-lg">
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        {topTab === 'pulpit' && (
          <div className="space-y-5">
            <DashboardFallback
              orders={orders}
              tracksByOrderId={tracksByOrderId}
              onOpenOrder={(orderId) => {
                setTopTab('zamowienia');
                setActiveOrderId(orderId);
              }}
              onGoToCalculator={() => setTopTab('kalkulator')}
            />
            {canViewFinance(currentRole) && <BackupCard />}
          </div>
        )}

        {topTab === 'zamowienia' && (
          <OrdersBoardView
            role={currentRole}
            orders={orders}
            tracksByOrderId={tracksByOrderId}
            usersById={usersById}
            onOpenOrder={(order) => setActiveOrderId(order.id)}
            onCreateOrder={handleCreateOrder}
            onDeleteOrder={handleDeleteOrder}
          />
        )}

       {topTab === 'kalkulator' && (
          <StairCalculatorView
            canSetPrice={canSetPrice(currentRole)}
            canEditPriceList={canEditPriceList(currentRole)}
            onSendToOrders={handleCreateFromCalculator}
            onToast={showToast}
          />
        )}

        {topTab === 'finanse' && canViewFinance(currentRole) && (
          <FinanceView
            orders={orders}
            refreshKey={costsVersion}
            canEditQuote={canSetPrice(currentRole)}
            onOpenOrder={setActiveOrderId}
            onToast={showToast}
          />
        )}

        {topTab === 'uzytkownicy' && canManageUsers(currentRole) && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="p-3">E-mail</th>
                  <th className="p-3">Rola</th>
                  <th className="p-3">Aktywne</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {users.map((u) => (
                  <tr key={u.user_id}>
                    <td className="p-3 text-zinc-100">{u.email}</td>
                    <td className="p-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleUpdateUserRole(u.user_id, e.target.value, u.is_active)}
                        className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                      >
                        <option value={ROLES.BIURO}>Biuro</option>
                        <option value={ROLES.WLASCICIEL}>Właściciel</option>
                        <option value={ROLES.WSPOLNIK}>Wspólnik</option>
                        <option value={ROLES.ADMIN}>Administrator</option>
                      </select>
                    </td>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={Boolean(u.is_active)}
                        onChange={(e) => handleUpdateUserRole(u.user_id, u.role, e.target.checked)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <OrderDetailDrawer
        key={activeOrderId || 'none'}
        order={activeOrder}
        costs={orderCosts.orderId === activeOrderId ? orderCosts.items : []}
        costsLoading={orderCosts.orderId !== activeOrderId}
        costsError={orderCosts.orderId === activeOrderId ? orderCosts.error : ''}
        userId={session.user.id}
        onAddCost={handleAddCost}
        onDeleteCost={handleDeleteCost}
        role={currentRole}
        users={users}
        projectVersions={projectVersions}
        materials={materials}
        productionTracks={activeOrderTracks}
        comments={comments}
        history={history}
        scheduleChanges={scheduleChanges}
        onClose={() => setActiveOrderId(null)}
        onSaveOrderStage={handleSaveOrderStage}
        onAcceptQuote={handleAcceptQuote}
        onUpdateSixWeekDeadline={handleUpdateSchedule}
        onUploadProjectVersion={handleUploadProjectVersion}
        onApproveProjectVersion={handleApproveProjectVersion}
        onSendProjectToClient={handleSendProjectToClient}
        onClientApproveProject={handleClientApproveProject}
        onAddMaterial={handleAddMaterial}
        onUpdateMaterial={handleUpdateMaterial}
        onSaveProductionTrack={handleSaveProductionTrack}
        onAddComment={handleAddComment}
        onDeleteComment={handleDeleteComment}
        onAdvanceStage={handleAdvanceStage}
        onOpenProjectFile={handleOpenProjectFile}
        onDeleteOrder={handleDeleteOrder}
        onListFiles={handleListFiles}
        onUploadFiles={handleUploadFiles}
        onDeleteFile={handleDeleteFile}
      />
    </div>
  );
}

function LoginForm({ onLogin, error, loading }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onLogin(email.trim(), password);
      }}
      className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-4"
    >
      <img src="/favicon.svg" alt="Logo LEVELON" className="h-20 w-20 mx-auto rounded-2xl border border-zinc-800" />
      <div className="text-center">
        <div className="text-xs font-mono text-brand-400">LEVELON.PL</div>
        <h1 className="text-xl font-bold">Logowanie do LEVELON OS</h1>
      </div>
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}
      <label className="block space-y-1 text-xs">
        <span className="text-zinc-400">E-mail</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
        />
      </label>
      <label className="block space-y-1 text-xs">
        <span className="text-zinc-400">Hasło</span>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
        />
      </label>
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-zinc-950 font-semibold py-2 text-sm"
      >
        {loading ? 'Logowanie...' : 'Zaloguj się'}
      </button>
    </form>
  );
}