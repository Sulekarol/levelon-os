import React, { useMemo, useState } from 'react';
import { FolderCheck } from 'lucide-react';
import {
  PRODUCTION_TRACKS,
  STAGE_TABS,
  canCreateOrder,
  canDeleteOrder,
  canSetPrice,
  isOrderIncomplete,
  computeSixWeekClock,
  formatIsoWeek,
  isOrderInTab,
  isOrderDone,
  stageLabel,
} from '../lib/workflow';

function trackBadgeClass(status) {
  switch (status) {
    case 'gotowe':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    case 'w_trakcie':
      return 'bg-brand-500/15 text-brand-300 border-brand-500/40';
    case 'wstrzymane':
      return 'bg-red-500/15 text-red-300 border-red-500/40';
    default:
      return 'bg-zinc-800 text-zinc-400 border-zinc-700';
  }
}

export function OrdersBoardView({
  role,
  orders = [],
  tracksByOrderId = {},
  usersById = {},
  onOpenOrder,
  onCreateOrder,
  onDeleteOrder,
}) {
  const [folder, setFolder] = useState('active'); // 'active' | 'done'
  const [activeTab, setActiveTab] = useState('all');
  const [weldSubFilter, setWeldSubFilter] = useState('all'); // 'all' | 'spawanie' | 'szlifowanie'
  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formError, setFormError] = useState('');
  const [draft, setDraft] = useState({
    client_name: '',
    client_phone: '',
    client_email: '',
    city: '',
    address: '',
    structure_type: '',
    scope_summary: '',
    initial_notes: '',
    installation_date: '',
    quote_amount_net: '',
  });

  const canAdd = canCreateOrder(role);
  const canPrice = canSetPrice(role);

  const tabCounts = useMemo(() => {
    const counts = {};
    for (const tab of STAGE_TABS) {
      counts[tab.key] = orders.filter((o) => isOrderInTab(o, tracksByOrderId, tab.key)).length;
    }
    return counts;
  }, [orders, tracksByOrderId]);

  const doneOrders = useMemo(
    () =>
      orders
        .filter(isOrderDone)
        .sort((a, b) => String(b.completed_at || '').localeCompare(String(a.completed_at || ''))),
    [orders]
  );
  const activeCount = orders.length - doneOrders.length;

  const q = search.trim().toLowerCase();
  const matchesSearch = (order) => {
    if (!q) return true;
    return [
      order.order_number,
      order.client_name,
      order.title,
      order.city,
      order.address,
      order.structure_type,
      usersById[order.responsible_user_id],
    ].some((value) => String(value || '').toLowerCase().includes(q));
  };

  const filteredOrders = (
    folder === 'done'
      ? doneOrders
      : orders.filter((order) => {
          if (!isOrderInTab(order, tracksByOrderId, activeTab)) return false;
          if (activeTab === 'warsztat_spawalniczy' && weldSubFilter !== 'all') {
            const tracks = tracksByOrderId[order.id] || [];
            const target = tracks.find((t) => t.track === weldSubFilter);
            if (!target || target.status === 'oczekuje') return false;
          }
          return true;
        })
  ).filter(matchesSearch);

  // żeby szukany klient nie „zniknął”, gdy jego zamówienie jest już zakończone
  const doneMatches = folder === 'active' && q ? doneOrders.filter(matchesSearch).length : 0;

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!draft.client_name.trim() || !draft.city.trim() || !draft.address.trim() || !draft.structure_type.trim()) {
      setFormError('Uzupełnij klienta, miejscowość, adres oraz rodzaj konstrukcji.');
      return;
    }

    const week = draft.installation_date ? formatIsoWeek(draft.installation_date) : '';
    const { quote_amount_net: amount, ...fields } = draft;
    const created = await onCreateOrder({
      ...fields,
      ...(amount === '' ? {} : { quote_amount_net: Number(amount) }),
      installation_week: week || null,
      installation_date: draft.installation_date || null,
      current_stage: 'wycena',
      stage_status: 'w_toku',
      quote_status: 'robocza',
    });
    if (!created) return;

    setDraft({
      client_name: '',
      client_phone: '',
      client_email: '',
      city: '',
      address: '',
      structure_type: '',
      scope_summary: '',
      initial_notes: '',
      installation_date: '',
      quote_amount_net: '',
    });
    setShowCreateForm(false);
  }

  return (
    <div className="space-y-4">
      {/* Foldery: w realizacji / zrealizowane */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1 text-sm sm:max-w-md">
        {[
          { key: 'active', label: 'W realizacji', count: activeCount },
          { key: 'done', label: 'Zrealizowane', count: doneOrders.length },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={folder === item.key}
            onClick={() => {
              setFolder(item.key);
              setShowCreateForm(false);
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 font-medium ${
              folder === item.key ? 'bg-brand-500 text-zinc-950 font-semibold' : 'text-zinc-300'
            }`}
          >
            {item.key === 'done' && <FolderCheck size={16} />}
            {item.label}
            <span className="font-mono text-xs opacity-75">{item.count}</span>
          </button>
        ))}
      </div>

      {/* Pasek zakładek etapów z licznikami */}
      {folder === 'active' && (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STAGE_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const count = tabCounts[tab.key] ?? 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  if (tab.key !== 'warsztat_spawalniczy') {
                    setWeldSubFilter('all');
                  }
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs whitespace-nowrap transition border ${
                  isActive
                    ? 'bg-brand-500 text-zinc-950 border-brand-400 font-semibold'
                    : 'bg-zinc-950/60 text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-zinc-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono ${
                    isActive
                      ? 'bg-zinc-950/20 text-zinc-950 font-bold'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Podfiltry dla Warsztatu spawalniczego */}
        {activeTab === 'warsztat_spawalniczy' && (
          <div className="mt-2 pt-2 border-t border-zinc-800 flex flex-wrap items-center gap-2 px-1">
            <span className="text-[11px] text-zinc-400">Statusy warsztatu:</span>
            {[
              { key: 'all', label: 'Wszystkie aktywne' },
              { key: PRODUCTION_TRACKS.SPAWANIE, label: 'Spawanie (Właściciel)' },
              { key: PRODUCTION_TRACKS.SZLIFOWANIE, label: 'Szlifowanie (Wspólnik)' },
            ].map((sub) => (
              <button
                key={sub.key}
                type="button"
                onClick={() => setWeldSubFilter(sub.key)}
                className={`px-2.5 py-1 rounded-md text-xs border transition ${
                  weldSubFilter === sub.key
                    ? 'bg-brand-500/20 text-brand-300 border-brand-500/50 font-medium'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Wyszukiwarka i przycisk dodawania zamówienia */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Szukaj po kliencie, projekcie, numerze, lokalizacji lub osobie..."
          className="w-full sm:max-w-md rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-brand-500 focus:outline-none"
        />
        {canAdd && folder === 'active' && (
          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 font-semibold px-4 py-2 text-sm transition shrink-0"
          >
            {showCreateForm ? 'Zamknij formularz' : '+ Nowe zamówienie (Wycena)'}
          </button>
        )}
      </div>

      {/* Formularz szybkiego dodania zamówienia (Etap 1: Wycena) */}
      {showCreateForm && canAdd && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-brand-500/40 bg-zinc-900 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-brand-400">
              Nowe zamówienie — Etap 1: Wycena
            </h3>
            <span className="text-[11px] text-zinc-400">Dostępne dla każdego użytkownika</span>
          </div>

          {formError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              value={draft.client_name}
              onChange={(e) => setDraft({ ...draft, client_name: e.target.value })}
              placeholder="Imię i nazwisko klienta *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.client_phone}
              onChange={(e) => setDraft({ ...draft, client_phone: e.target.value })}
              placeholder="Telefon kontaktowy"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.client_email}
              onChange={(e) => setDraft({ ...draft, client_email: e.target.value })}
              placeholder="E-mail klienta"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.city}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
              placeholder="Miejscowość inwestycji *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              placeholder="Adres inwestycji *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.structure_type}
              onChange={(e) => setDraft({ ...draft, structure_type: e.target.value })}
              placeholder="Rodzaj konstrukcji (np. belka centralna) *"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              type="date"
              value={draft.installation_date}
              onChange={(e) => setDraft({ ...draft, installation_date: e.target.value })}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.scope_summary}
              onChange={(e) => setDraft({ ...draft, scope_summary: e.target.value })}
              placeholder="Zakres prac"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            <input
              value={draft.initial_notes}
              onChange={(e) => setDraft({ ...draft, initial_notes: e.target.value })}
              placeholder="Wstępne informacje i uwagi"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
            {canPrice ? (
              <input
                type="number"
                min="0"
                value={draft.quote_amount_net}
                onChange={(e) => setDraft({ ...draft, quote_amount_net: e.target.value })}
                placeholder="Kwota netto (PLN)"
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            ) : (
              <p className="self-center text-xs text-zinc-500">
                Kwotę netto wpisują wspólnicy i administrator. Wycenę policzysz w Kalkulatorze.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 font-semibold px-4 py-1.5 text-sm"
            >
              Zapisz zamówienie
            </button>
          </div>
        </form>
      )}

      {/* Lista zamówień */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredOrders.map((order) => {
          const tracks = tracksByOrderId[order.id] || [];
          const spawanie = tracks.find((t) => t.track === PRODUCTION_TRACKS.SPAWANIE);
          const szlifowanie = tracks.find((t) => t.track === PRODUCTION_TRACKS.SZLIFOWANIE);
          const stolarnia = tracks.find((t) => t.track === PRODUCTION_TRACKS.STOLARNIA);
          const clock = computeSixWeekClock(order);
          const responsible = usersById[order.responsible_user_id] || 'Nie przypisano';
          const installWeek = order.installation_week || formatIsoWeek(order.installation_date);

          const incomplete = isOrderIncomplete(order);
          const done = isOrderDone(order);

          return (
            <div key={order.id} className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onOpenOrder(order)}
              className="flex-1 text-left rounded-xl border border-zinc-800 hover:border-brand-500/60 bg-zinc-900/80 p-4 space-y-3 transition flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-brand-400">{order.order_number}</div>
                    <div className="text-base font-semibold text-zinc-100">
                      {order.client_name || order.title}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {[order.city, order.address].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 shrink-0">
                    {stageLabel(order.current_stage, true)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {!done && (
                    <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-300">
                      Status: {order.stage_status}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-300">
                    Wycena: {order.quote_status}
                  </span>
                </div>

                {/* Odznaki równoległej produkcji */}
                {!done && (
                <div className="flex flex-wrap gap-1 text-[11px]">
                  <span className={`px-1.5 py-0.5 rounded border ${trackBadgeClass(spawanie?.status)}`}>
                    Spawanie: {spawanie?.status || 'oczekuje'}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border ${trackBadgeClass(szlifowanie?.status)}`}>
                    Szlifowanie: {szlifowanie?.status || 'oczekuje'}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border ${trackBadgeClass(stolarnia?.status)}`}>
                    Stolarnia: {stolarnia?.status || 'oczekuje'}
                  </span>
                </div>
                )}

                {/* Zegar 6 tygodni */}
                {done ? (
                  <div className="rounded-lg px-2.5 py-1.5 text-xs border bg-emerald-500/10 border-emerald-500/40 text-emerald-200 font-medium">
                    ✓ Zrealizowane
                    {order.completed_at ? ` ${new Date(order.completed_at).toLocaleDateString('pl-PL')}` : ''}
                  </div>
                ) : (
                <div
                  className={`rounded-lg px-2.5 py-1.5 text-xs border ${
                    !clock.active
                      ? 'bg-zinc-950/60 border-zinc-800 text-zinc-400'
                      : clock.isOverdue
                      ? 'bg-red-500/15 border-red-500/40 text-red-200 font-medium'
                      : 'bg-brand-500/10 border-brand-500/30 text-brand-200 font-medium'
                  }`}
                >
                  {clock.label}
                </div>
                )}
              </div>

              <div className="pt-2 border-t border-zinc-800/80 space-y-1 text-xs text-zinc-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">Odp.: {responsible}</span>
                  <span className="text-zinc-200 font-mono shrink-0">
                    {installWeek ? `${installWeek}` : 'Brak tyg.'}
                    {order.installation_date ? ` (${order.installation_date})` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="truncate">{order.structure_type}</span>
                  <span className="text-brand-400 font-medium">Szczegóły →</span>
                </div>
              </div>
            </button>
              {incomplete && (
                <div className="rounded-xl border border-yellow-500/50 bg-yellow-500/10 p-3 space-y-2">
                  <div className="text-xs font-semibold text-yellow-200">
                    Do uzupełnienia · {Number(order.quote_amount_net || 0).toLocaleString('pl-PL')} zł netto
                  </div>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenOrder(order)}
                      className="flex-1 rounded-lg bg-brand-500 text-zinc-950 font-semibold py-2"
                    >
                      Uzupełnij dane
                    </button>
                    {canDeleteOrder(order) && (
                      <button
                        type="button"
                        onClick={() => onDeleteOrder(order)}
                        className="rounded-lg border border-red-500/50 text-red-300 px-4 py-2"
                      >
                        Usuń
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filteredOrders.length === 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-8 text-center text-sm text-zinc-400">
          {folder === 'done' && !q
            ? 'Brak zrealizowanych zamówień. Trafiają tu po kliknięciu „Zakończ realizację” w kroku Montaż.'
            : 'Brak zamówień w wybranej zakładce lub dla podanego filtra.'}
        </div>
      )}

      {doneMatches > 0 && (
        <button
          type="button"
          onClick={() => setFolder('done')}
          className="w-full rounded-lg border border-emerald-500/40 py-2.5 text-sm text-emerald-200"
        >
          Pasujące w folderze Zrealizowane: {doneMatches} →
        </button>
      )}
    </div>
  );
}
