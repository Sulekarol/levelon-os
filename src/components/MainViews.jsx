import React, { useMemo, useState } from 'react';
import {
  ROLE_LABELS,
  ROLES,
  canAccessAdminSettings,
  canEditSection,
  validatePhonePL,
} from '../lib/permissions';

function progressPercent(status, pipeline) {
  if (!Array.isArray(pipeline) || pipeline.length === 0) return 0;
  const idx = pipeline.findIndex((p) => p.label === status);
  if (idx < 0) return 0;
  return Math.round(((idx + 1) / pipeline.length) * 100);
}

function isOverdue(item) {
  if (!item.deadline_date || item.status_general === 'zakonczone') return false;
  const today = new Date().toISOString().slice(0, 10);
  return item.deadline_date < today;
}

export function PulpitView({ orders, pipelines, onOpenOrder }) {
  const stats = useMemo(() => {
    const active = orders.filter((o) => o.status_general !== 'zakonczone');
    const overdue = active.filter(isOverdue);
    const pendingDecision = active.filter((o) => Boolean(o.decision_pending));
    const upcoming = [...active]
      .filter((o) => o.deadline_date)
      .sort((a, b) => a.deadline_date.localeCompare(b.deadline_date))
      .slice(0, 6);

    const steelPipe = pipelines.stal || [];
    const woodPipe = pipelines.drewno || [];

    const avgSteel =
      active.length === 0
        ? 0
        : Math.round(
            active.reduce((acc, o) => acc + progressPercent(o.steel_status, steelPipe), 0) /
              active.length
          );

    const avgWood =
      active.length === 0
        ? 0
        : Math.round(
            active.reduce((acc, o) => acc + progressPercent(o.wood_status, woodPipe), 0) /
              active.length
          );

    return {
      activeCount: active.length,
      overdueCount: overdue.length,
      pendingCount: pendingDecision.length,
      upcoming,
      avgSteel,
      avgWood,
    };
  }, [orders, pipelines]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Aktywne realizacje" value={stats.activeCount} accent="orange" />
        <KpiCard label="Najbliższe terminy" value={stats.upcoming.length} accent="zinc" />
        <KpiCard label="Zaległe zadania" value={stats.overdueCount} accent="red" />
        <KpiCard label="Oczekujące na decyzję" value={stats.pendingCount} accent="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">Postęp prac — Stal</h3>
            <span className="text-sm font-bold text-orange-400">{stats.avgSteel}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-orange-500 transition-all"
              style={{ width: `${stats.avgSteel}%` }}
            />
          </div>
          <p className="text-xs text-zinc-400">
            Średni postęp aktywnych realizacji względem niezależnego pipeline&apos;u stali.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">Postęp prac — Drewno</h3>
            <span className="text-sm font-bold text-orange-400">{stats.avgWood}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all"
              style={{ width: `${stats.avgWood}%` }}
            />
          </div>
          <p className="text-xs text-zinc-400">
            Średni postęp aktywnych realizacji względem niezależnego pipeline&apos;u drewna.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
        <h3 className="text-sm font-semibold text-zinc-100 mb-3">Najbliższe terminy</h3>
        {stats.upcoming.length === 0 ? (
          <p className="text-sm text-zinc-400">Brak zaplanowanych terminów dla aktywnych zleceń.</p>
        ) : (
          <div className="divide-y divide-zinc-800">
            {stats.upcoming.map((o) => {
              const late = isOverdue(o);
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onOpenOrder(o)}
                  className="w-full py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-left hover:bg-zinc-800/40 px-2 rounded-lg transition"
                >
                  <div>
                    <span className="text-xs font-mono text-orange-400 mr-2">
                      {o.order_number}
                    </span>
                    <span className="text-sm font-medium text-zinc-100">
                      {o.client_name || o.title}
                    </span>
                    <span className="block sm:inline sm:ml-2 text-xs text-zinc-400">
                      {o.city}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                      Stal: {o.steel_status}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                      Drewno: {o.wood_status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        late
                          ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                          : 'bg-zinc-800 text-zinc-200'
                      }`}
                    >
                      {o.deadline_date}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({ label, value, accent }) {
  const borderClass =
    accent === 'orange'
      ? 'border-orange-500/40'
      : accent === 'red'
      ? 'border-red-500/40'
      : accent === 'amber'
      ? 'border-amber-500/40'
      : 'border-zinc-800';

  return (
    <div className={`rounded-xl border ${borderClass} bg-zinc-900/80 p-4`}>
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 text-2xl font-bold text-zinc-100">{value}</div>
    </div>
  );
}

export function RealizacjeView({
  role,
  orders,
  clients,
  pipelines,
  onOpenOrder,
  onCreateOrder,
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState('');
  const [draft, setDraft] = useState({
    client_id: clients[0]?.id || '',
    title: '',
    scope_summary: '',
    city: '',
    address: '',
    deadline_date: '',
  });

  const canCreate = canEditSection(role, 'basic');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status_general !== statusFilter) return false;
      if (!q) return true;
      return (
        String(o.order_number || '').toLowerCase().includes(q) ||
        String(o.client_name || '').toLowerCase().includes(q) ||
        String(o.title || '').toLowerCase().includes(q) ||
        String(o.city || '').toLowerCase().includes(q) ||
        String(o.status_general || '').toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter]);

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!draft.client_id) {
      setFormError('Wybierz klienta z listy.');
      return;
    }
    if (!draft.title.trim() || !draft.city.trim() || !draft.address.trim()) {
      setFormError('Uzupełnij nazwę zlecenia, miejscowość oraz adres.');
      return;
    }
    await onCreateOrder(draft);
    setDraft({
      client_id: clients[0]?.id || '',
      title: '',
      scope_summary: '',
      city: '',
      address: '',
      deadline_date: '',
    });
    setShowCreate(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col sm:flex-row gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj po kliencie, numerze, mieście, statusie..."
            className="w-full sm:max-w-md rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
          >
            <option value="all">Wszystkie statusy</option>
            <option value="nowe">Nowe</option>
            <option value="w_trakcie">W trakcie</option>
            <option value="oczekuje_na_decyzje">Oczekuje na decyzję</option>
            <option value="zakonczone">Zakończone</option>
          </select>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-lg bg-orange-500 hover:bg-orange-600 text-zinc-950 font-semibold px-4 py-2 text-sm transition shrink-0"
          >
            {showCreate ? 'Zamknij formularz' : '+ Nowa realizacja'}
          </button>
        )}
      </div>

      {showCreate && canCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-orange-500/40 bg-zinc-900 p-4 space-y-3"
        >
          <h3 className="text-sm font-semibold text-orange-400">Nowa realizacja</h3>
          {formError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select
              value={draft.client_id}
              onChange={(e) => setDraft({ ...draft, client_id: e.target.value })}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="">-- Wybierz klienta --</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city || 'brak miasta'})
                </option>
              ))}
            </select>
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Nazwa / typ schodów *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              type="date"
              value={draft.deadline_date}
              onChange={(e) => setDraft({ ...draft, deadline_date: e.target.value })}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.city}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
              placeholder="Miejscowość *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              placeholder="Adres montażu *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.scope_summary}
              onChange={(e) => setDraft({ ...draft, scope_summary: e.target.value })}
              placeholder="Skrót zakresu (np. belka centralna + dąb AA)"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="rounded-lg bg-orange-500 hover:bg-orange-600 text-zinc-950 font-semibold px-4 py-1.5 text-sm"
            >
              Utwórz realizację
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map((order) => {
          const steelPct = progressPercent(order.steel_status, pipelines.stal);
          const woodPct = progressPercent(order.wood_status, pipelines.drewno);
          return (
            <button
              key={order.id}
              type="button"
              onClick={() => onOpenOrder(order)}
              className="text-left rounded-xl border border-zinc-800 hover:border-orange-500/60 bg-zinc-900/80 p-4 space-y-3 transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-orange-400">{order.order_number}</div>
                  <div className="text-base font-semibold text-zinc-100">
                    {order.client_name || order.title}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {order.city} · {order.address}
                  </div>
                </div>
                <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 shrink-0">
                  {order.status_general}
                </span>
              </div>

              {order.scope_summary && (
                <p className="text-xs text-zinc-300 line-clamp-2">{order.scope_summary}</p>
              )}

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-zinc-400">
                  <span>Stal: {order.steel_status}</span>
                  <span>{steelPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-orange-500" style={{ width: `${steelPct}%` }} />
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>Drewno: {order.wood_status}</span>
                  <span>{woodPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-amber-500" style={{ width: `${woodPct}%` }} />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-400 pt-1 border-t border-zinc-800/80">
                <span>Termin: {order.deadline_date || 'nie ustalono'}</span>
                <span className="text-orange-400 font-medium">Otwórz kartę →</span>
              </div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-8 text-center text-sm text-zinc-400">
          Brak realizacji spełniających kryteria wyszukiwania.
        </div>
      )}
    </div>
  );
}

export function KlienciView({ role, clients, orders, onCreateClient, onOpenOrder }) {
  const canEdit = role === ROLES.ADMIN || role === ROLES.BIURO;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');

  async function handleAdd(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Podaj nazwę lub imię i nazwisko klienta.');
      return;
    }
    if (!validatePhonePL(phone)) {
      setError('Nieprawidłowy format numeru telefonu (np. +48 600 000 000).');
      return;
    }
    await onCreateClient({ name, phone, email, city, address });
    setName('');
    setPhone('');
    setEmail('');
    setCity('');
    setAddress('');
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3"
        >
          <h3 className="text-sm font-semibold text-zinc-100">Dodaj klienta</h3>
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Klient / firma *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Telefon"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Miejscowość"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Adres"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-orange-500 hover:bg-orange-600 text-zinc-950 font-semibold px-4 py-2 text-sm"
          >
            Zapisz klienta
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {clients.map((client) => {
          const clientOrders = orders.filter((o) => o.client_id === client.id);
          return (
            <div
              key={client.id}
              className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-zinc-100">{client.name}</div>
                  <div className="text-xs text-zinc-400">
                    {client.city} {client.address ? `· ${client.address}` : ''}
                  </div>
                </div>
                <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-orange-400 font-medium">
                  Realizacje: {clientOrders.length}
                </span>
              </div>
              <div className="text-xs text-zinc-400 flex flex-wrap gap-3">
                {client.phone && <span>Tel: {client.phone}</span>}
                {client.email && <span>E-mail: {client.email}</span>}
              </div>
              {clientOrders.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-1.5">
                  {clientOrders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onOpenOrder(o)}
                      className="text-xs px-2 py-1 rounded bg-zinc-800 hover:bg-orange-500/20 hover:text-orange-300 text-zinc-200 transition"
                    >
                      {o.order_number}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function UzytkownicyUstawieniaView({
  role,
  users,
  pipelines,
  onUpdateUserRole,
  onSavePipelines,
}) {
  const [draftSteel, setDraftSteel] = useState(
    (pipelines.stal || []).map((p) => p.label).join('\n')
  );
  const [draftWood, setDraftWood] = useState(
    (pipelines.drewno || []).map((p) => p.label).join('\n')
  );

  if (!canAccessAdminSettings(role)) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-6 text-sm text-zinc-300">
        Ten panel jest dostępny wyłącznie dla roli <strong className="text-orange-400">Administrator</strong>.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-zinc-100">Użytkownicy i role</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-400">
                <th className="py-2 pr-3">E-mail</th>
                <th className="py-2 pr-3">Rola</th>
                <th className="py-2 pr-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td className="py-2.5 pr-3 text-zinc-100">{u.email}</td>
                  <td className="py-2.5 pr-3">
                    <select
                      value={u.role}
                      onChange={(e) => onUpdateUserRole(u.user_id, e.target.value, u.is_active)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      {Object.entries(ROLE_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 pr-3">
                    <button
                      type="button"
                      onClick={() => onUpdateUserRole(u.user_id, u.role, !u.is_active)}
                      className={`text-xs px-2.5 py-1 rounded ${
                        u.is_active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {u.is_active ? 'Aktywne' : 'Zablokowane'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            Niezależne etapy statusów (kolejność od góry = kolejność w pipeline)
          </h3>
          <p className="text-xs text-zinc-400">
            Wpisz każdy etap w osobnej linii. Zmiana statusu stali nigdy nie zmienia statusu drewna.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-orange-400">Etapy — Stal</label>
            <textarea
              rows={7}
              value={draftSteel}
              onChange={(e) => setDraftSteel(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100 font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-amber-400">Etapy — Drewno</label>
            <textarea
              rows={7}
              value={draftWood}
              onChange={(e) => setDraftWood(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100 font-mono"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            const stal = draftSteel
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
            const drewno = draftWood
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
            onSavePipelines({ stal, drewno });
          }}
          className="rounded-lg bg-orange-500 hover:bg-orange-600 text-zinc-950 font-semibold px-4 py-2 text-sm"
        >
          Zapisz etapy statusów
        </button>
      </div>
    </div>
  );
}
