import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  ROLES,
  ROLE_LABELS,
  canManageUsers,
  normalizeRole,
} from './lib/workflow';
import { OrdersBoardView } from './components/OrdersBoardView';
import { OrderDetailDrawer } from './components/OrderDetailDrawer';

function ConfigScreen() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full rounded-2xl border border-orange-500/40 bg-zinc-900 p-6 space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-orange-400">
          LEVELON OS — Konfiguracja
        </div>
        <h1 className="text-xl font-bold">Brak połączenia z backendem Supabase</h1>
        <p className="text-sm text-zinc-300">
          Uzupełnij <code className="text-zinc-100">VITE_SUPABASE_URL</code> oraz{' '}
          <code className="text-zinc-100">VITE_SUPABASE_ANON_KEY</code> w{' '}
          <code className="text-zinc-100">.env.local</code> i na Vercel, a następnie wykonaj Redeploy.
        </p>
      </div>
    </div>
  );
}

function LoginScreen({ onLogin, error, loading }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onLogin(email.trim(), password);
        }}
        className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-4"
      >
        <div>
          <div className="text-xs font-mono text-orange-400">LEVELON.PL</div>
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
          className="w-full rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-zinc-950 font-semibold py-2 text-sm"
        >
          {loading ? 'Logowanie...' : 'Zaloguj się'}
        </button>
      </form>
    </div>
  );
}

const STAGE_FIELDS = {
  wycena: [
    'client_name',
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
    return <ConfigScreen />;
  }

  const [session, setSession] = useState(null);
  const [roleInfo, setRoleInfo] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const [topTab, setTopTab] = useState('zamowienia'); // 'zamowienia' | 'uzytkownicy'
  const [toast, setToast] = useState('');

  const [orders, setOrders] = useState([]);
  const [tracksByOrderId, setTracksByOrderId] = useState({});
  const [users, setUsers] = useState([]);

  const [activeOrderId, setActiveOrderId] = useState(null);
  const [projectVersions, setProjectVersions] = useState([]);
  const [materials, setMaterials] = useState([]);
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

  const loadBoardData = useCallback(async (roleValue) => {
    if (!roleValue) return;

    const [ordersRes, tracksRes] = await Promise.all([
      supabase.from('zamowienia').select('*').order('updated_at', { ascending: false }),
      supabase.from('produkcja_etapy').select('*'),
    ]);

    if (ordersRes.error) {
      showToast(`Błąd pobierania zamówień: ${ordersRes.error.message}`);
    } else {
      setOrders(ordersRes.data || []);
    }

    const groupedTracks = {};
    for (const row of tracksRes.data || []) {
      if (!groupedTracks[row.zamowienie_id]) groupedTracks[row.zamowienie_id] = [];
      groupedTracks[row.zamowienie_id].push(row);
    }
    setTracksByOrderId(groupedTracks);

    if (roleValue === ROLES.ADMIN) {
      const usersRes = await supabase
        .from('user_roles')
        .select('user_id, email, role, is_active')
        .order('email', { ascending: true });
      setUsers(usersRes.data || []);
    } else {
      setUsers([]);
    }
  }, [showToast]);

  const loadOrderDetails = useCallback(async (orderId) => {
    if (!orderId) return;

    const [versionsRes, materialsRes, commentsRes, historyRes, scheduleRes] =
      await Promise.all([
        supabase
          .from('wersje_projektu')
          .select('*')
          .eq('zamowienie_id', orderId)
          .order('version_no', { ascending: false }),
        supabase
          .from('materialy_zamowienia')
          .select('*')
          .eq('zamowienie_id', orderId)
          .order('planned_delivery_date', { ascending: true }),
        supabase
          .from('komentarze_etapu')
          .select('*')
          .eq('zamowienie_id', orderId)
          .order('created_at', { ascending: true }),
        supabase
          .from('historia_zmian')
          .select('*')
          .eq('zamowienie_id', orderId)
          .order('created_at', { ascending: false }),
        supabase
          .from('zmiany_terminow')
          .select('*')
          .eq('zamowienie_id', orderId)
          .order('created_at', { ascending: false }),
      ]);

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

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        setSession(nextSession);
        await loadRole(nextSession?.user);
        setAuthLoading(false);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadRole]);

  useEffect(() => {
    if (currentRole) {
      loadBoardData(currentRole);
    }
  }, [currentRole, loadBoardData]);

  useEffect(() => {
    if (activeOrderId) {
      loadOrderDetails(activeOrderId);
    }
  }, [activeOrderId, loadOrderDetails]);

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

    if (error) return showToast(`Błąd tworzenia zamówienia: ${error.message}`);
    showToast(`Utworzono zamówienie ${data.order_number}.`);
    await loadBoardData(currentRole);
    setActiveOrderId(data.id);
  }

  async function handleSaveOrderStage(orderId, stageKey, prevOrder, nextForm) {
    const fields = STAGE_FIELDS[stageKey] || [];
    const patch = {};
    const auditRows = [];

    for (const field of fields) {
      const oldVal = prevOrder[field] ?? '';
      const rawNew = nextForm[field] ?? '';
      const newVal =
        field === 'quote_amount_net' && rawNew !== '' ? Number(rawNew) : rawNew === '' ? null : rawNew;
      patch[field] = newVal;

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
    if (error) return showToast(`Błąd zapisu etapu: ${error.message}`);

    if (auditRows.length > 0) {
      await supabase.from('historia_zmian').insert(auditRows);
    }

    showToast('Zapisano etap.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleAcceptQuote(orderId) {
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('zamowienia')
      .update({
        quote_status: 'zaakceptowana',
        quote_accepted_at: nowIso,
        quote_accepted_by: session.user.id,
        current_stage: 'pomiary',
        stage_status: 'w_toku',
      })
      .eq('id', orderId);

    if (error) return showToast(`Błąd akceptacji wyceny: ${error.message}`);

    await supabase.from('historia_zmian').insert({
      zamowienie_id: orderId,
      stage_key: 'oczekuje_na_akceptacje',
      field_name: 'quote_status',
      old_value: 'oczekuje_na_akceptacje',
      new_value: 'zaakceptowana',
      changed_by: session.user.id,
      changed_by_email: session.user.email,
    });

    showToast('Wycena zaakceptowana — zamówienie przeszło do Pomiarów.');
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

    await supabase.from('historia_zmian').insert({
      zamowienie_id: orderId,
      stage_key: scheduleType === 'target_6w_deadline' ? 'projektowanie' : 'montaz',
      field_name: scheduleType,
      old_value: oldValue || '',
      new_value: newValue,
      changed_by: session.user.id,
      changed_by_email: session.user.email,
    });

    showToast('Zapisano nowy termin.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleUploadProjectVersion(orderId, versionNo, file, notes) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${orderId}/projects/v${versionNo}_${Date.now()}_${safeName}`;

    const { error: upErr } = await supabase.storage
      .from('levelon-media')
      .upload(storagePath, file, { upsert: false });
    if (upErr) return showToast(`Błąd uploadu projektu: ${upErr.message}`);

    const { error: dbErr } = await supabase.from('wersje_projektu').insert({
      zamowienie_id: orderId,
      version_no: versionNo,
      file_name: file.name,
      storage_path: storagePath,
      notes: notes || null,
      created_by: session.user.id,
    });
    if (dbErr) return showToast(`Błąd zapisu wersji projektu: ${dbErr.message}`);

    showToast(`Dodano wersję projektu v${versionNo}.`);
    await loadOrderDetails(orderId);
  }

  async function handleApproveProjectVersion(orderId) {
    const { error } = await supabase
      .from('zamowienia')
      .update({
        project_approved_internally_at: new Date().toISOString(),
        project_approved_internally_by: session.user.id,
      })
      .eq('id', orderId);
    if (error) return showToast(`Błąd akceptacji projektu: ${error.message}`);
    showToast('Projekt zaakceptowany wewnętrznie.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleSendProjectToClient(orderId) {
    const { error } = await supabase
      .from('zamowienia')
      .update({ project_sent_to_client_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) return showToast(`Błąd oznaczenia wysyłki: ${error.message}`);
    showToast('Oznaczono wysyłkę projektu do inwestora.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleClientApproveProject(orderId) {
    const approvedAt = new Date().toISOString();
    const { error } = await supabase
      .from('zamowienia')
      .update({ project_client_approved_at: approvedAt })
      .eq('id', orderId);
    if (error) return showToast(`Błąd akceptacji inwestora: ${error.message}`);
    showToast('Projekt zaakceptowany przez inwestora — uruchomiono zegar 6 tygodni.');
    await Promise.all([loadBoardData(currentRole), loadOrderDetails(orderId)]);
  }

  async function handleAddMaterial(orderId, payload) {
    const { error } = await supabase.from('materialy_zamowienia').insert({
      ...payload,
      zamowienie_id: orderId,
      updated_by: session.user.id,
    });
    if (error) return showToast(`Błąd dodawania materiału: ${error.message}`);
    showToast('Dodano materiał.');
    await loadOrderDetails(orderId);
  }

  async function handleUpdateMaterial(materialId, patch) {
    const { error } = await supabase
      .from('materialy_zamowienia')
      .update({ ...patch, updated_by: session.user.id, updated_at: new Date().toISOString() })
      .eq('id', materialId);
    if (error) return showToast(`Błąd aktualizacji materiału: ${error.message}`);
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

    await supabase.from('historia_zmian').insert({
      zamowienie_id: orderId,
      stage_key: trackKey === 'malarnia' ? 'malarnia' : 'produkcja',
      field_name: `${trackKey}.status`,
      old_value: '',
      new_value: trackDraft.status || 'oczekuje',
      changed_by: session.user.id,
      changed_by_email: session.user.email,
    });

    showToast(`Zapisano ${trackKey}.`);
    await loadBoardData(currentRole);
  }

  async function handleAddComment(orderId, stageKey, body) {
    const { error } = await supabase.from('komentarze_etapu').insert({
      zamowienie_id: orderId,
      stage_key: stageKey,
      seq_no: 1, // nadpisywane automatycznie przez trigger trg_assign_comment_seq
      body,
      author_id: session.user.id,
      author_email: session.user.email,
    });
    if (error) return showToast(`Błąd dodawania komentarza: ${error.message}`);
    showToast('Dodano komentarz.');
    await loadOrderDetails(orderId);
  }

  async function handleDeleteComment(commentId) {
    const { error } = await supabase
      .from('komentarze_etapu')
      .delete()
      .eq('id', commentId);
    if (error) return showToast(`Błąd usuwania komentarza: ${error.message}`);
    showToast('Usunięto komentarz.');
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
    return <LoginScreen onLogin={handleLogin} error={authError} loading={authLoading} />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-black tracking-wider text-orange-500 text-lg">LEVELON OS</span>
          <span className="text-xs px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
            {ROLE_LABELS[currentRole] || currentRole}
          </span>
        </div>

        <nav className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTopTab('zamowienia')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              topTab === 'zamowienia'
                ? 'bg-orange-500 text-zinc-950 font-semibold'
                : 'text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            Zamówienia
          </button>
          {canManageUsers(currentRole) && (
            <button
              type="button"
              onClick={() => setTopTab('uzytkownicy')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                topTab === 'uzytkownicy'
                  ? 'bg-orange-500 text-zinc-950 font-semibold'
                  : 'text-zinc-300 hover:bg-zinc-900'
              }`}
            >
              Użytkownicy
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2 text-xs">
          <span className="hidden md:inline text-zinc-400">{session.user.email}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-zinc-300 hover:bg-zinc-900"
          >
            Wyloguj
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-orange-500/50 bg-zinc-900 px-4 py-2.5 text-xs text-orange-200 shadow-lg">
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        {topTab === 'zamowienia' && (
          <OrdersBoardView
            role={currentRole}
            orders={orders}
            tracksByOrderId={tracksByOrderId}
            usersById={usersById}
            onOpenOrder={(order) => setActiveOrderId(order.id)}
            onCreateOrder={handleCreateOrder}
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
        order={activeOrder}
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
      />
    </div>
  );
}
