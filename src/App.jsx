import React, { useCallback, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { ROLE_LABELS, ROLES, canAccessAdminSettings } from './lib/permissions';
import {
  KlienciView,
  PulpitView,
  RealizacjeView,
  UzytkownicyUstawieniaView,
} from './components/MainViews';
import { RealizacjaDrawer } from './components/RealizacjaDrawer';

const DEFAULT_PIPELINES = {
  stal: [
    { label: 'do ustalenia', sort_order: 1 },
    { label: 'materiał', sort_order: 2 },
    { label: 'cięcie', sort_order: 3 },
    { label: 'spawanie', sort_order: 4 },
    { label: 'malowanie', sort_order: 5 },
    { label: 'gotowe', sort_order: 6 },
    { label: 'montaż', sort_order: 7 },
  ],
  drewno: [
    { label: 'do ustalenia', sort_order: 1 },
    { label: 'zamówienie', sort_order: 2 },
    { label: 'cięcie i klejenie', sort_order: 3 },
    { label: 'szlifowanie', sort_order: 4 },
    { label: 'wykończenie', sort_order: 5 },
    { label: 'gotowe', sort_order: 6 },
    { label: 'montaż', sort_order: 7 },
  ],
};

function ConfigScreen() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full rounded-2xl border border-orange-500/40 bg-zinc-900 p-6 space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-orange-400">
          LEVELON OS — Konfiguracja
        </div>
        <h1 className="text-xl font-bold">Brak połączenia z backendem Supabase</h1>
        <p className="text-sm text-zinc-300">
          Aplikacja nie zapisuje danych lokalnie jako „udawany sukces”, dopóki nie uzupełnisz
          zmiennych środowiskowych:
        </p>
        <pre className="rounded-lg bg-zinc-950 border border-zinc-800 p-3 text-xs text-orange-300 overflow-x-auto">
{`VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...`}
        </pre>
        <p className="text-xs text-zinc-400">
          Uzupełnij je w pliku <code className="text-zinc-200">.env.local</code> oraz w{' '}
          <strong className="text-zinc-200">Vercel → Settings → Environment Variables</strong>, a
          następnie wykonaj Redeploy.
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
        className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 space-y-4"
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

export default function App() {
  if (!isSupabaseConfigured || !supabase) {
    return <ConfigScreen />;
  }

  const [session, setSession] = useState(null);
  const [roleInfo, setRoleInfo] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState('pulpit');
  const [toast, setToast] = useState('');
  const [clients, setClients] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [pipelines, setPipelines] = useState(DEFAULT_PIPELINES);

  const [activeOrderId, setActiveOrderId] = useState(null);
  const [pricingItems, setPricingItems] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [files, setFiles] = useState([]);
  const [notes, setNotes] = useState([]);
  const [history, setHistory] = useState([]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }, []);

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

  const loadWorkspace = useCallback(async (currentRole) => {
    if (!currentRole) return;

    const [clientsRes, ordersRes, pipesRes] = await Promise.all([
      supabase.from('klienci').select('*').order('created_at', { ascending: false }),
      supabase.from('realizacje').select('*').order('updated_at', { ascending: false }),
      supabase.from('status_pipelines').select('*').order('sort_order', { ascending: true }),
    ]);

    const clientsList = clientsRes.data || [];
    const clientMap = Object.fromEntries(clientsList.map((c) => [c.id, c.name]));

    setClients(clientsList);
    setOrders(
      (ordersRes.data || []).map((o) => ({
        ...o,
        client_name: clientMap[o.client_id] || '',
      }))
    );

    if (pipesRes.data && pipesRes.data.length > 0) {
      const stal = pipesRes.data.filter((p) => p.track === 'stal');
      const drewno = pipesRes.data.filter((p) => p.track === 'drewno');
      setPipelines({
        stal: stal.length ? stal : DEFAULT_PIPELINES.stal,
        drewno: drewno.length ? drewno : DEFAULT_PIPELINES.drewno,
      });
    }

    if (currentRole === ROLES.ADMIN) {
      const usersRes = await supabase
        .from('user_roles')
        .select('user_id, email, role, is_active, created_at')
        .order('email', { ascending: true });
      setUsers(usersRes.data || []);
    }
  }, []);

  const loadOrderDetails = useCallback(async (orderId) => {
    if (!orderId) return;
    const [pricingRes, photosRes, filesRes, notesRes, historyRes] = await Promise.all([
      supabase
        .from('wyceny_pozycje')
        .select('*')
        .eq('realizacja_id', orderId)
        .order('sort_order', { ascending: true }),
      supabase
        .from('zdjecia_realizacji')
        .select('*')
        .eq('realizacja_id', orderId)
        .order('created_at', { ascending: false }),
      supabase
        .from('pliki_realizacji')
        .select('*')
        .eq('realizacja_id', orderId)
        .order('created_at', { ascending: false }),
      supabase
        .from('notatki_realizacji')
        .select('*')
        .eq('realizacja_id', orderId)
        .order('created_at', { ascending: false }),
      supabase
        .from('historia_zmian')
        .select('*')
        .eq('realizacja_id', orderId)
        .order('created_at', { ascending: false }),
    ]);

    setPricingItems(pricingRes.data || []);
    setFiles(filesRes.data || []);
    setNotes(notesRes.data || []);
    setHistory(historyRes.data || []);

    const rawPhotos = photosRes.data || [];
    const signedPhotos = await Promise.all(
      rawPhotos.map(async (p) => {
        const { data } = await supabase.storage
          .from('levelon-media')
          .createSignedUrl(p.storage_path, 3600);
        return { ...p, preview_url: data?.signedUrl || '' };
      })
    );
    setPhotos(signedPhotos);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadRole(data.session?.user);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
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
    if (roleInfo?.role) {
      loadWorkspace(roleInfo.role);
    }
  }, [roleInfo, loadWorkspace]);

  useEffect(() => {
    if (activeOrderId) {
      loadOrderDetails(activeOrderId);
    }
  }, [activeOrderId, loadOrderDetails]);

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

  async function handleCreateClient(payload) {
    const { error } = await supabase.from('klienci').insert({
      ...payload,
      created_by: session.user.id,
    });
    if (error) return showToast(`Błąd zapisu klienta: ${error.message}`);
    showToast('Dodano klienta.');
    await loadWorkspace(roleInfo.role);
  }

  async function handleCreateOrder(draft) {
    const orderNumber = `LVL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const { data, error } = await supabase
      .from('realizacje')
      .insert({
        ...draft,
        order_number: orderNumber,
        created_by: session.user.id,
        lead_user_id: session.user.id,
      })
      .select()
      .single();
    if (error) return showToast(`Błąd tworzenia realizacji: ${error.message}`);
    showToast(`Utworzono ${data.order_number}.`);
    await loadWorkspace(roleInfo.role);
    setActiveOrderId(data.id);
  }

  async function handleSaveSection(orderId, sectionKey, prevOrder, nextForm) {
    const allowedFieldsBySection = {
      basic: ['title', 'scope_summary', 'city', 'address', 'deadline_date', 'status_general'],
      dimensions: [
        'floor_height_cm',
        'opening_width_cm',
        'opening_length_cm',
        'slab_thickness_cm',
        'steps_count',
        'measurement_notes',
      ],
      steel: [
        'steel_construction',
        'steel_profiles',
        'steel_sheets',
        'steel_balustrade',
        'steel_finish',
        'steel_status',
        'steel_notes',
      ],
      wood: [
        'wood_species',
        'wood_grade',
        'wood_thickness_mm',
        'wood_steps_count',
        'wood_finish',
        'wood_protection',
        'wood_status',
        'wood_notes',
      ],
    };

    const fields = allowedFieldsBySection[sectionKey] || [];
    const patch = { updated_at: new Date().toISOString() };
    const auditRows = [];

    for (const field of fields) {
      const oldVal = prevOrder[field] ?? '';
      const newVal = nextForm[field] ?? '';
      patch[field] = newVal === '' ? null : newVal;
      if (String(oldVal) !== String(newVal)) {
        auditRows.push({
          realizacja_id: orderId,
          changed_by: session.user.id,
          changed_by_email: session.user.email,
          section: sectionKey,
          field_name: field,
          old_value: String(oldVal),
          new_value: String(newVal),
        });
      }
    }

    const { error } = await supabase.from('realizacje').update(patch).eq('id', orderId);
    if (error) return showToast(`Błąd zapisu (serwer): ${error.message}`);

    if (auditRows.length > 0) {
      await supabase.from('historia_zmian').insert(auditRows);
    }

    showToast('Zapisano sekcję i dopisano do historii zmian.');
    await Promise.all([loadWorkspace(roleInfo.role), loadOrderDetails(orderId)]);
  }

  async function handleSavePricingItems(orderId, items, summary) {
    const { error: orderErr } = await supabase
      .from('realizacje')
      .update({ ...summary, updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (orderErr) return showToast(`Błąd zapisu płatności: ${orderErr.message}`);

    await supabase.from('wyceny_pozycje').delete().eq('realizacja_id', orderId);
    if (items.length > 0) {
      const rows = items.map((row, idx) => ({
        realizacja_id: orderId,
        name: row.name || 'Pozycja',
        qty: Number(row.qty || 0),
        unit_price: Number(row.unit_price || 0),
        sort_order: idx,
      }));
      const { error: itemsErr } = await supabase.from('wyceny_pozycje').insert(rows);
      if (itemsErr) return showToast(`Błąd pozycji wyceny: ${itemsErr.message}`);
    }

    await supabase.from('historia_zmian').insert({
      realizacja_id: orderId,
      changed_by: session.user.id,
      changed_by_email: session.user.email,
      section: 'pricing',
      field_name: 'wycena_i_platnosci',
      old_value: 'poprzednia wycena',
      new_value: `pozycji: ${items.length}, zaliczka: ${summary.advance_paid}`,
    });

    showToast('Zapisano wycenę i płatności.');
    await loadOrderDetails(orderId);
  }

  async function handleAddNote(orderId, body) {
    const scope =
      roleInfo.role === ROLES.STAL
        ? 'stal'
        : roleInfo.role === ROLES.DREWNO
        ? 'drewno'
        : roleInfo.role === ROLES.BIURO
        ? 'biuro'
        : 'ogólne';
    const { error } = await supabase.from('notatki_realizacji').insert({
      realizacja_id: orderId,
      scope,
      body,
      author_id: session.user.id,
    });
    if (error) return showToast(`Błąd zapisu notatki: ${error.message}`);
    showToast('Dodano notatkę.');
    await loadOrderDetails(orderId);
  }

  async function handleUploadPhoto(orderId, filesList, category, description, onProgress) {
    for (let i = 0; i < filesList.length; i++) {
      const file = filesList[i];
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${orderId}/photos/${Date.now()}_${i}_${safeName}`;
      const mime = file.type || 'application/octet-stream';

      const { error: upErr } = await supabase.storage
        .from('levelon-media')
        .upload(path, file, { contentType: mime, upsert: false });

      if (upErr) {
        showToast(`Nie udało się wysłać ${file.name}: ${upErr.message}`);
        continue;
      }

      const { error: dbErr } = await supabase.from('zdjecia_realizacji').insert({
        realizacja_id: orderId,
        storage_path: path,
        mime_type: mime,
        category,
        description,
        uploaded_by: session.user.id,
      });

      if (dbErr) {
        showToast(`Błąd zapisu rekordu zdjęcia: ${dbErr.message}`);
        continue;
      }

      onProgress?.(Math.round(((i + 1) / filesList.length) * 100));
    }

    showToast('Zakończono wysyłanie zdjęć.');
    await loadOrderDetails(orderId);
  }

  async function handleDeletePhoto(photo) {
    await supabase.storage.from('levelon-media').remove([photo.storage_path]);
    const { error } = await supabase.from('zdjecia_realizacji').delete().eq('id', photo.id);
    if (error) return showToast(`Błąd usuwania zdjęcia: ${error.message}`);
    showToast('Usunięto zdjęcie.');
    await loadOrderDetails(photo.realizacja_id);
  }

  async function handleUploadFile(orderId, file, docType) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${orderId}/files/${Date.now()}_${safeName}`;
    const { error: upErr } = await supabase.storage.from('levelon-media').upload(path, file);
    if (upErr) return showToast(`Błąd wysyłania pliku: ${upErr.message}`);

    const { error: dbErr } = await supabase.from('pliki_realizacji').insert({
      realizacja_id: orderId,
      doc_type: docType,
      file_name: file.name,
      storage_path: path,
      uploaded_by: session.user.id,
    });
    if (dbErr) return showToast(`Błąd zapisu pliku: ${dbErr.message}`);
    showToast('Dodano dokument.');
    await loadOrderDetails(orderId);
  }

  async function handleUpdateUserRole(userId, nextRole, nextActive) {
    const { error } = await supabase
      .from('user_roles')
      .update({ role: nextRole, is_active: nextActive })
      .eq('user_id', userId);
    if (error) return showToast(`Błąd zmiany roli: ${error.message}`);
    showToast('Zaktualizowano rolę użytkownika.');
    await loadWorkspace(roleInfo.role);
  }

  async function handleSavePipelines({ stal, drewno }) {
    await supabase.from('status_pipelines').delete().in('track', ['stal', 'drewno']);
    const rows = [
      ...stal.map((label, idx) => ({ track: 'stal', label, sort_order: idx + 1 })),
      ...drewno.map((label, idx) => ({ track: 'drewno', label, sort_order: idx + 1 })),
    ];
    const { error } = await supabase.from('status_pipelines').insert(rows);
    if (error) return showToast(`Błąd zapisu pipeline: ${error.message}`);
    showToast('Zapisano etapy stali i drewna.');
    await loadWorkspace(roleInfo.role);
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-300 flex items-center justify-center text-sm">
        Ładowanie LEVELON OS...
      </div>
    );
  }

  if (!session || !roleInfo) {
    return <LoginScreen onLogin={handleLogin} error={authError} loading={authLoading} />;
  }

  const activeOrder = orders.find((o) => o.id === activeOrderId) || null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-black tracking-wider text-orange-500 text-lg">LEVELON OS</span>
          <span className="text-xs px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
            {ROLE_LABELS[roleInfo.role] || roleInfo.role}
          </span>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {[
            { id: 'pulpit', label: 'Pulpit' },
            { id: 'realizacje', label: 'Realizacje' },
            { id: 'klienci', label: 'Klienci' },
            ...(canAccessAdminSettings(roleInfo.role)
              ? [{ id: 'ustawienia', label: 'Użytkownicy i ustawienia' }]
              : []),
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                tab === item.id
                  ? 'bg-orange-500 text-zinc-950 font-semibold'
                  : 'text-zinc-300 hover:bg-zinc-900'
              }`}
            >
              {item.label}
            </button>
          ))}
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
        {tab === 'pulpit' && (
          <PulpitView
            orders={orders}
            pipelines={pipelines}
            onOpenOrder={(o) => setActiveOrderId(o.id)}
          />
        )}
        {tab === 'realizacje' && (
          <RealizacjeView
            role={roleInfo.role}
            orders={orders}
            clients={clients}
            pipelines={pipelines}
            onOpenOrder={(o) => setActiveOrderId(o.id)}
            onCreateOrder={handleCreateOrder}
          />
        )}
        {tab === 'klienci' && (
          <KlienciView
            role={roleInfo.role}
            clients={clients}
            orders={orders}
            onCreateClient={handleCreateClient}
            onOpenOrder={(o) => setActiveOrderId(o.id)}
          />
        )}
        {tab === 'ustawienia' && (
          <UzytkownicyUstawieniaView
            role={roleInfo.role}
            users={users}
            pipelines={pipelines}
            onUpdateUserRole={handleUpdateUserRole}
            onSavePipelines={handleSavePipelines}
          />
        )}
      </main>

      <RealizacjaDrawer
        order={activeOrder}
        role={roleInfo.role}
        pipelines={pipelines}
        pricingItems={pricingItems}
        photos={photos}
        files={files}
        notes={notes}
        history={history}
        onClose={() => setActiveOrderId(null)}
        onSaveSection={handleSaveSection}
        onSavePricingItems={handleSavePricingItems}
        onAddNote={handleAddNote}
        onUploadPhoto={handleUploadPhoto}
        onDeletePhoto={handleDeletePhoto}
        onUploadFile={handleUploadFile}
      />
    </div>
  );
}
