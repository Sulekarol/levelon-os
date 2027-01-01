import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MATERIAL_STATUSES,
  ORDER_STAGES,
  PRODUCTION_STATUSES,
  PRODUCTION_TRACKS,
  canAcceptQuote,
  canAddComment,
  canAddCost,
  canDeleteCost,
  canViewFinance,
  canDeleteFile,
  canDeleteOrder,
  canDeleteComment,
  canEditProductionTrack,
  canEditStage,
  canSetPrice,
  computeSixWeekClock,
  isOrderDone,
  stageLabel,
  DONE_STAGE,
  formatIsoWeek,
  getStageEditorHint,
  normalizeRole,
  PLACEHOLDER_CLIENT,
  ROLES,
} from '../lib/workflow';
import { COST_CATEGORIES, EMPTY_AMOUNT, amountsOf, formatMoney, sumCosts, toDay } from '../lib/finance';
import { AmountFields } from './AmountFields';
import { MaterialCost } from './MaterialCost';
import { OrderCosts } from './OrderCosts';
import { useThumbUrls } from '../lib/useThumbUrls';
import { FileThumb } from './FileThumb';

function PermissionBadge({ editable, hint }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span
        className={`px-2 py-0.5 rounded border font-medium ${
          editable
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
            : 'bg-zinc-800 text-zinc-400 border-zinc-700'
        }`}
      >
        {editable ? 'Edycja dostępna' : 'Tylko podgląd'}
      </span>
      <span className="text-zinc-400">{hint}</span>
    </div>
  );
}

function HeaderMoney({ label, value, note, bad }) {
  return (
    <div className="min-w-0 px-2 py-1.5 leading-tight">
      <div className="text-[10px] text-zinc-500">{label}</div>
      <div className={`text-[13px] sm:text-sm font-bold tabular-nums ${bad ? 'text-red-400' : 'text-zinc-100'}`}>{value}</div>
      {note && <div className="text-[10px] tabular-nums text-zinc-500">{note}</div>}
    </div>
  );
}

export function OrderDetailDrawer({
  order,
  role,
  users = [],
  projectVersions = [],
  materials = [],
  costs = [],
  costsLoading = false,
  costsError = '',
  userId,
  onAddCost,
  onDeleteCost,
  productionTracks = [],
  comments = [],
  history = [],
  scheduleChanges = [],
  onClose,
  onSaveOrderStage,
  onAcceptQuote,
  onUpdateSixWeekDeadline,
  onUploadProjectVersion,
  onApproveProjectVersion,
  onSendProjectToClient,
  onClientApproveProject,
  onAddMaterial,
  onUpdateMaterial,
  onSaveProductionTrack,
  onAddComment,
  onDeleteComment,
  onAdvanceStage,
  onOpenProjectFile,
  onDeleteOrder,
  onListFiles,
  onUploadFiles,
  onDeleteFile,
}) {
  const normalizedRole = normalizeRole(role);
  const [selectedStage, setSelectedStage] = useState('wycena');
  const [form, setForm] = useState(order || {});
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Zmiana terminu (6 tyg. lub montaż) z wymaganym powodem
  const [scheduleModal, setScheduleModal] = useState(null); // null | { type: 'target_6w_deadline' | 'installation_date', value: string, reason: string }

  // Wersje projektu
  const [addingVersion, setAddingVersion] = useState(false);
  const [versionNotes, setVersionNotes] = useState('');

  // Materiały
  const [matDraft, setMatDraft] = useState({
    material_type: '',
    quantity: '',
    unit: 'szt.',
    supplier: '',
    planned_delivery_date: '',
    status: 'do_zamowienia',
    notes: '',
  });
  const [matAmount, setMatAmount] = useState(EMPTY_AMOUNT);
  const [matCategory, setMatCategory] = useState('inne');
  const [matMessage, setMatMessage] = useState('');
  const costsRef = useRef(null);

  // Komentarze etapowe
  const [commentBody, setCommentBody] = useState('');

  useEffect(() => {
    if (!order) return;
    setForm(order);
    setSelectedStage(isOrderDone(order) ? 'montaz' : order.current_stage || 'wycena');
    setDirty(false);
    setFeedback('');
  }, [order]);

  useEffect(() => {
    function handleBeforeUnload(e) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const userMap = useMemo(() => {
    const map = {};
    for (const u of users) {
      map[u.user_id] = u.email || u.user_id;
    }
    return map;
  }, [users]);

  const tracksByKey = useMemo(() => {
    const map = {};
    for (const t of productionTracks) {
      map[t.track] = { ...t };
    }
    return map;
  }, [productionTracks]);

  const [trackDrafts, setTrackDrafts] = useState({});
  useEffect(() => {
    setTrackDrafts(tracksByKey);
  }, [tracksByKey]);

  const stageComments = useMemo(
    () =>
      comments
        .filter((c) => c.stage_key === selectedStage)
        .sort((a, b) => Number(a.seq_no || 0) - Number(b.seq_no || 0)),
    [comments, selectedStage]
  );

  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const orderId = order?.id;

  useEffect(() => {
    let active = true;
    setFiles([]);
    if (orderId) onListFiles(orderId).then((list) => active && setFiles(list));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const thumbs = useThumbUrls([
    ...files.map((f) => f.path),
    ...projectVersions.map((v) => v.storage_path),
  ]);

  async function handleFilesPicked(e) {
    const input = e.target;
    const picked = Array.from(input.files || []);
    if (!picked.length) return;
    setUploading(true);
    await onUploadFiles(order.id, picked);
    setFiles(await onListFiles(order.id));
    setUploading(false);
    input.value = '';
  }

  async function handleDeleteFile(file) {
    if (await onDeleteFile(file.path, file.name)) setFiles(await onListFiles(order.id));
  }

  if (!order) return null;

  const stageIndex = ORDER_STAGES.findIndex((s) => s.key === order.current_stage);
  const nextStage = stageIndex >= 0 ? ORDER_STAGES[stageIndex + 1] : null;
  // z akceptacji wyceny przechodzi się przyciskiem "Zaakceptuj wycenę"
  const canAdvance =
    nextStage &&
    order.current_stage !== 'oczekuje_na_akceptacje' &&
    canEditStage(normalizedRole, order.current_stage);

  const clock = computeSixWeekClock(form);
  const installWeek = form.installation_week || formatIsoWeek(form.installation_date);
  const canEditSelectedStage = canEditStage(normalizedRole, selectedStage);
  const canEditPrice = canSetPrice(normalizedRole);
  const canEditSchedule =
    normalizedRole === ROLES.ADMIN ||
    normalizedRole === ROLES.WLASCICIEL ||
    normalizedRole === ROLES.WSPOLNIK;
  const canEditInstallSchedule =
    normalizedRole === ROLES.ADMIN ||
    normalizedRole === ROLES.WSPOLNIK ||
    normalizedRole === ROLES.BIURO;
  const canEditMat =
    normalizedRole === ROLES.ADMIN ||
    normalizedRole === ROLES.BIURO ||
    normalizedRole === ROLES.WSPOLNIK;

  // pasek „ile warty projekt, ile wydaliśmy” — dla ról z dostępem do finansów
  const showMoney = canViewFinance(normalizedRole);
  const costTotal = sumCosts(costs);
  // w pasku pełne złote, żeby duże kwoty mieściły się na telefonie (grosze są na liście)
  const projectNet = Math.round(Number(order.quote_amount_net) || 0);
  const leftNet = projectNet - Math.round(costTotal.net);
  const moneyReady = !costsLoading && !costsError;
  const canDeleteThisCost = (cost) => canDeleteCost(normalizedRole, cost, userId);

  function confirmLeave(fn) {
    if (dirty) {
      const ok = window.confirm('Masz niezapisane zmiany. Czy na pewno chcesz opuścić ten widok?');
      if (!ok) return;
    }
    setDirty(false);
    setFeedback('');
    fn?.();
  }

  async function handleSaveStageForm(e) {
    e.preventDefault();
    setFeedback('');
    const nextWeek = form.installation_date ? formatIsoWeek(form.installation_date) : form.installation_week;
    await onSaveOrderStage(order.id, selectedStage, order, {
      ...form,
      installation_week: nextWeek || null,
    });
    setDirty(false);
    setFeedback('Zapisano zmiany etapu i dopisano do historii.');
  }

  async function handleScheduleModalSubmit(e) {
    e.preventDefault();
    if (!scheduleModal?.value || scheduleModal.reason.trim().length < 3) {
      setFeedback('Podaj nowy termin oraz powód zmiany (min. 3 znaki).');
      return;
    }
    await onUpdateSixWeekDeadline(
      order.id,
      scheduleModal.type,
      scheduleModal.type === 'target_6w_deadline'
        ? form.target_6w_deadline
        : form.installation_date,
      scheduleModal.value,
      scheduleModal.reason.trim()
    );
    setScheduleModal(null);
    setFeedback('Zapisano nowy termin i wpis w rejestrze zmian terminów.');
  }

  // wybór pliku od razu dodaje wersję — osobny przycisk bez pliku nic nie robił
  async function handleVersionPicked(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const nextVersion =
      projectVersions.reduce((max, v) => Math.max(max, Number(v.version_no || 0)), 0) + 1;
    setAddingVersion(true);
    const added = await onUploadProjectVersion(order.id, nextVersion, file, versionNotes.trim());
    setAddingVersion(false);
    if (added) setVersionNotes('');
    input.value = '';
  }

  async function handleMaterialSubmit(e) {
    e.preventDefault();
    if (!matDraft.material_type.trim() || Number(matDraft.quantity) <= 0) {
      return setMatMessage('Wpisz rodzaj materiału i ilość.');
    }
    // koszt jest opcjonalny — można go dopisać później przy pozycji
    const amounts = amountsOf(matAmount);
    if (!amounts && (matAmount.net.trim() || matAmount.gross.trim())) {
      return setMatMessage('Popraw kwotę kosztu.');
    }
    setMatMessage('');
    const added = await onAddMaterial(
      order.id,
      {
        ...matDraft,
        quantity: Number(matDraft.quantity),
        planned_delivery_date: matDraft.planned_delivery_date || null,
      },
      amounts && {
        ...amounts,
        category: matCategory,
        cost_date: toDay(new Date()),
        description: matDraft.material_type.trim().slice(0, 500),
        stage_key: 'zamowienie_materialow',
      }
    );
    if (!added) return;
    setMatAmount(EMPTY_AMOUNT);
    setMatCategory('inne');
    setMatDraft({
      material_type: '',
      quantity: '',
      unit: 'szt.',
      supplier: '',
      planned_delivery_date: '',
      status: 'do_zamowienia',
      notes: '',
    });
    setFeedback('Dodano pozycję materiałową.');
  }

  async function handleCommentSubmit(e) {
    e.preventDefault();
    if (!commentBody.trim()) return;
    await onAddComment(order.id, selectedStage, commentBody.trim());
    setCommentBody('');
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-5xl h-full bg-zinc-950 border-l border-zinc-800 flex flex-col">
        {/* Nagłówek karty zamówienia */}
        <div className="px-5 py-3 sm:py-4 border-b border-zinc-800 bg-zinc-900 flex flex-wrap items-start justify-between gap-2 sm:gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-brand-400 font-semibold">{form.order_number}</span>
              <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">
                Etap: {stageLabel(form.current_stage)}
              </span>
              {!isOrderDone(form) && (
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                  Status: {form.stage_status}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-zinc-100">
              {form.client_name} — {form.structure_type}
            </h2>
            <p className="text-xs text-zinc-400">
              {[form.city, form.address].filter(Boolean).join(', ') || 'Brak adresu'} · Tel.: {form.client_phone || '—'} · E-mail:{' '}
              {form.client_email || '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`rounded-lg px-3 py-1.5 text-xs border ${
                !clock.active
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-400'
                  : clock.isOverdue
                  ? 'bg-red-500/15 border-red-500/40 text-red-200'
                  : 'bg-brand-500/15 border-brand-500/40 text-brand-200'
              }`}
            >
              {clock.label}
            </div>
            <div className="rounded-lg px-3 py-1.5 text-xs border border-zinc-700 bg-zinc-950 text-zinc-200">
              Montaż: <span className="font-mono">{installWeek || '—'}</span>{' '}
              {form.installation_date ? `(${form.installation_date})` : ''}
            </div>
            <button
              type="button"
              onClick={() => confirmLeave(onClose)}
              className="rounded-lg border border-zinc-700 hover:bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200"
            >
              Zamknij
            </button>
          </div>

          {showMoney && (
            <div className="grid w-full grid-cols-3 *:min-w-0 divide-x divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950">
              <HeaderMoney label="Projekt netto" value={projectNet ? formatMoney(projectNet) : 'brak kwoty'} />
              <button
                type="button"
                onClick={() => costsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="text-left"
              >
                <HeaderMoney
                  label="Koszty netto"
                  value={moneyReady ? formatMoney(Math.round(costTotal.net)) : '…'}
                  note={moneyReady ? `brutto ${formatMoney(Math.round(costTotal.gross))}` : undefined}
                />
              </button>
              <HeaderMoney
                label="Zostaje netto"
                value={moneyReady && projectNet ? formatMoney(leftNet) : '—'}
                bad={moneyReady && projectNet > 0 && leftNet < 0}
              />
            </div>
          )}
        </div>

        {/* Oś 8 etapów procesu */}
        <div className="px-5 py-2.5 border-b border-zinc-800 bg-zinc-900/50 flex items-center gap-1.5 overflow-x-auto">
          {ORDER_STAGES.map((st, idx) => {
            const active = selectedStage === st.key;
            const editable = canEditStage(normalizedRole, st.key);
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => confirmLeave(() => setSelectedStage(st.key))}
                className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap border flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-brand-500 text-zinc-950 border-brand-400 font-semibold'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <span className="font-mono opacity-75">{idx + 1}.</span>
                <span>{st.label}</span>
                {!active && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      editable ? 'bg-emerald-400' : 'bg-zinc-600'
                    }`}
                    title={editable ? 'Edycja dostępna' : 'Tylko podgląd'}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Treść karty */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {feedback && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {feedback}
            </div>
          )}

          {canAdvance && (
            <button
              type="button"
              onClick={() =>
                confirmLeave(() => {
                  if (window.confirm(`Przenieść zamówienie do etapu „${nextStage.label}”?`)) {
                    onAdvanceStage(order.id, order.current_stage, nextStage.key);
                  }
                })
              }
              className="w-full rounded-lg border border-brand-500/50 bg-brand-500/15 text-brand-200 px-4 py-2.5 text-sm font-semibold"
            >
              Dalej: {nextStage.label} →
            </button>
          )}

          {/* Osoby odpowiedzialne i terminy */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs">
            <div>
              <div className="text-zinc-400">Osoba odpowiedzialna</div>
              <div className="text-zinc-100 font-medium mt-0.5">
                {userMap[form.responsible_user_id] || 'Nie przypisano'}
              </div>
            </div>
            <div>
              <div className="text-zinc-400">Akceptacja wyceny</div>
              <div className="text-zinc-100 font-medium mt-0.5">
                {form.quote_accepted_at
                  ? `${String(form.quote_accepted_at).slice(0, 16).replace('T', ' ')} (${
                      userMap[form.quote_accepted_by] || 'użytkownik'
                    })`
                  : 'Oczekuje'}
              </div>
            </div>
            <div>
              <div className="text-zinc-400">Zegar 6 tyg. / Montaż</div>
              <div className="flex flex-wrap gap-2 mt-1">
                {canEditSchedule && form.target_6w_deadline && (
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleModal({
                        type: 'target_6w_deadline',
                        value: form.target_6w_deadline,
                        reason: '',
                      })
                    }
                    className="text-brand-400 hover:underline"
                  >
                    Zmień termin 6 tyg.
                  </button>
                )}
                {canEditInstallSchedule && (
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleModal({
                        type: 'installation_date',
                        value: form.installation_date || '',
                        reason: '',
                      })
                    }
                    className="text-sky-400 hover:underline"
                  >
                    Zmień montaż
                  </button>
                )}
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
            <h3 className="text-sm font-bold text-zinc-100">Zdjęcia i pliki ({files.length})</h3>
            <label className="block text-center rounded-lg border border-dashed border-brand-500/50 py-3 text-sm text-brand-300 cursor-pointer">
              {uploading ? 'Wysyłam…' : '+ Dodaj zdjęcia lub Excel'}
              <input
                type="file"
                multiple
                accept="image/*,.xlsx,.xls,.csv,.pdf"
                disabled={uploading}
                onChange={handleFilesPicked}
                className="hidden"
              />
            </label>
            {files.map((f) => (
              <div key={f.path} className="flex rounded-lg border border-zinc-800 text-xs text-zinc-200">
                <button
                  type="button"
                  onClick={() => onOpenProjectFile(f.path)}
                  className="flex-1 min-w-0 flex items-center gap-3 p-2 text-left"
                >
                  <FileThumb name={f.name} url={thumbs[f.path]} />
                  <span className="flex-1 min-w-0 break-all">{f.name}</span>
                  <span className="text-brand-400 shrink-0">Otwórz</span>
                </button>
                {canDeleteFile(role) && (
                  <button
                    type="button"
                    onClick={() => handleDeleteFile(f)}
                    aria-label={`Usuń ${f.name}`}
                    className="shrink-0 border-l border-zinc-800 px-3 py-2.5 text-red-300"
                  >
                    Usuń
                  </button>
                )}
              </div>
            ))}
          </section>

          <div ref={costsRef}>
            <OrderCosts
              costs={costs}
              loading={costsLoading}
              error={costsError}
              materials={materials}
              stageKey={selectedStage}
              showTotal={showMoney}
              canAdd={canAddCost(normalizedRole)}
              canDelete={canDeleteThisCost}
              onAdd={(cost) => onAddCost(order.id, cost)}
              onDelete={onDeleteCost}
            />
          </div>

          {/* 1. Wycena */}
          {selectedStage === 'wycena' && (
            <form onSubmit={handleSaveStageForm} className="space-y-4">
              <PermissionBadge editable={canEditSelectedStage || canEditPrice} hint={getStageEditorHint('wycena')} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <InputField
                  label="Klient"
                  value={form.client_name === PLACEHOLDER_CLIENT ? '' : form.client_name}
                  disabled={!canEditSelectedStage}
                  onChange={(v) => {
                    setForm({ ...form, client_name: v });
                    setDirty(true);
                  }}
                />
                {['client_phone', 'client_email'].map((key) => (
                  <InputField
                    key={key}
                    label={key === 'client_phone' ? 'Telefon' : 'E-mail'}
                    value={form[key] || ''}
                    disabled={!canEditSelectedStage}
                    onChange={(v) => {
                      setForm({ ...form, [key]: v });
                      setDirty(true);
                    }}
                  />
                ))}
                <InputField
                  label="Rodzaj konstrukcji"
                  value={form.structure_type}
                  disabled={!canEditSelectedStage}
                  onChange={(v) => {
                    setForm({ ...form, structure_type: v });
                    setDirty(true);
                  }}
                />
                <InputField
                  label="Miejscowość"
                  value={form.city}
                  disabled={!canEditSelectedStage}
                  onChange={(v) => {
                    setForm({ ...form, city: v });
                    setDirty(true);
                  }}
                />
                <InputField
                  label="Adres"
                  value={form.address}
                  disabled={!canEditSelectedStage}
                  onChange={(v) => {
                    setForm({ ...form, address: v });
                    setDirty(true);
                  }}
                />
                <InputField
                  label="Kwota wyceny netto (PLN)"
                  type="number"
                  value={form.quote_amount_net ?? ''}
                  disabled={!canEditPrice}
                  onChange={(v) => {
                    setForm({ ...form, quote_amount_net: v });
                    setDirty(true);
                  }}
                />
                <InputField
                  label="Planowany tydzień montażu (np. 2027-W12)"
                  value={form.installation_week || ''}
                  disabled={!canEditInstallSchedule || !canEditSelectedStage}
                  onChange={(v) => {
                    setForm({ ...form, installation_week: v });
                    setDirty(true);
                  }}
                />
              </div>
              <InputField
                label="Zakres prac"
                multiline
                value={form.scope_summary || ''}
                disabled={!canEditSelectedStage}
                onChange={(v) => {
                  setForm({ ...form, scope_summary: v });
                  setDirty(true);
                }}
              />
              <InputField
                label="Wstępne informacje i uwagi"
                multiline
                value={form.initial_notes || ''}
                disabled={!canEditSelectedStage}
                onChange={(v) => {
                  setForm({ ...form, initial_notes: v });
                  setDirty(true);
                }}
              />
              {(canEditSelectedStage || canEditPrice) && (
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-2 text-sm"
                >
                  {canEditSelectedStage ? 'Zapisz etap Wycena' : 'Zapisz kwotę'}
                </button>
              )}
            </form>
          )}

          {/* 2. Oczekuje na akceptację */}
          {selectedStage === 'oczekuje_na_akceptacje' && (
            <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <PermissionBadge
                editable={canAcceptQuote(normalizedRole)}
                hint={getStageEditorHint('oczekuje_na_akceptacje')}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <div className="text-xs text-zinc-400">Kwota netto</div>
                  <div className="text-lg font-bold text-zinc-100">
                    {Number(form.quote_amount_net || 0).toFixed(2)} zł
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Status wyceny</div>
                  <div className="text-lg font-bold text-brand-400">{form.quote_status}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Data akceptacji</div>
                  <div className="text-sm text-zinc-200 mt-1">
                    {form.quote_accepted_at
                      ? String(form.quote_accepted_at).slice(0, 16).replace('T', ' ')
                      : 'Niezaakceptowana'}
                  </div>
                </div>
              </div>
              {canAcceptQuote(normalizedRole) && form.quote_status !== 'zaakceptowana' && (
                <button
                  type="button"
                  onClick={() => onAcceptQuote(order.id)}
                  className="rounded-lg bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold px-4 py-2 text-sm"
                >
                  Zaakceptuj wycenę
                </button>
              )}
            </div>
          )}

          {/* 3. Pomiary */}
          {selectedStage === 'pomiary' && (
            <form onSubmit={handleSaveStageForm} className="space-y-4">
              <PermissionBadge editable={canEditSelectedStage} hint={getStageEditorHint('pomiary')} />
              <InputField
                label="Ustalenia i wymiary z pomiaru"
                multiline
                value={form.measurement_notes || ''}
                disabled={!canEditSelectedStage}
                onChange={(v) => {
                  setForm({ ...form, measurement_notes: v });
                  setDirty(true);
                }}
              />
              {canEditSelectedStage && (
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-2 text-sm"
                >
                  Zapisz pomiary
                </button>
              )}
            </form>
          )}

          {/* 4. Projektowanie i wersje projektu */}
          {selectedStage === 'projektowanie' && (
            <div className="space-y-4">
              <PermissionBadge
                editable={canEditSelectedStage}
                hint={getStageEditorHint('projektowanie')}
              />

              <div className="flex flex-wrap gap-2">
                {canEditSelectedStage && (
                  <>
                    <button
                      type="button"
                      onClick={() => onApproveProjectVersion(order.id)}
                      className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 px-3 py-1.5 text-xs font-semibold"
                    >
                      Akceptuj projekt (Właściciel/Wspólnik)
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendProjectToClient(order.id)}
                      className="rounded-lg border border-sky-500/50 bg-sky-500/15 text-sky-200 px-3 py-1.5 text-xs font-semibold"
                    >
                      Oznacz: wysłano do inwestora
                    </button>
                    <button
                      type="button"
                      onClick={() => onClientApproveProject(order.id)}
                      className="rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 px-3 py-1.5 text-xs font-semibold"
                    >
                      Akceptacja inwestora (start 6 tyg.)
                    </button>
                  </>
                )}
              </div>

              <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                <h3 className="text-sm font-bold text-zinc-100">
                  Pliki projektu ({projectVersions.length})
                </h3>
                {canEditSelectedStage && (
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <input
                      value={versionNotes}
                      onChange={(e) => setVersionNotes(e.target.value)}
                      placeholder="Uwagi do pliku (opcjonalnie)"
                      className="sm:flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                    />
                    <label className="text-center rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 font-semibold px-3 py-2.5 text-xs cursor-pointer">
                      {addingVersion ? 'Wysyłam…' : '+ Dodaj plik projektu'}
                      <input
                        type="file"
                        disabled={addingVersion}
                        onChange={handleVersionPicked}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
                {projectVersions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onOpenProjectFile(v.storage_path)}
                    className="w-full flex items-center gap-3 rounded-lg border border-zinc-800 p-2 text-left text-xs"
                  >
                    <FileThumb name={v.file_name} url={thumbs[v.storage_path]} />
                    <span className="flex-1 min-w-0">
                      <span className="block break-all">
                        <span className="font-mono text-brand-400 font-bold">v{v.version_no}</span>{' '}
                        <span className="text-zinc-100 font-medium">{v.file_name}</span>
                      </span>
                      <span className="block text-zinc-400 mt-0.5">{v.notes || 'Brak uwag'}</span>
                      <span className="block text-zinc-500 mt-0.5">
                        {String(v.created_at || '').slice(0, 16).replace('T', ' ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-brand-400">Otwórz</span>
                  </button>
                ))}
                {projectVersions.length === 0 && (
                  <div className="text-xs text-zinc-500">Brak plików projektu.</div>
                )}
              </section>
            </div>
          )}

          {/* 5. Zamówienie materiałów */}
          {selectedStage === 'zamowienie_materialow' && (
            <div className="space-y-4">
              <PermissionBadge
                editable={canEditMat}
                hint={getStageEditorHint('zamowienie_materialow')}
              />
              {canEditMat && (
                <form
                  onSubmit={handleMaterialSubmit}
                  className="grid grid-cols-1 sm:grid-cols-6 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs"
                >
                  <input
                    value={matDraft.material_type}
                    onChange={(e) => setMatDraft({ ...matDraft, material_type: e.target.value })}
                    placeholder="Rodzaj materiału *"
                    className="sm:col-span-2 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={matDraft.quantity}
                    onChange={(e) => setMatDraft({ ...matDraft, quantity: e.target.value })}
                    placeholder="Ilość *"
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                  />
                  <input
                    value={matDraft.supplier}
                    onChange={(e) => setMatDraft({ ...matDraft, supplier: e.target.value })}
                    placeholder="Dostawca"
                    className="sm:col-span-2 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                  />
                  <input
                    type="date"
                    value={matDraft.planned_delivery_date}
                    onChange={(e) =>
                      setMatDraft({ ...matDraft, planned_delivery_date: e.target.value })
                    }
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                  />
                  <AmountFields className="sm:col-span-4" value={matAmount} onChange={setMatAmount} />
                  <label className="min-w-0 text-zinc-400">
                    Kategoria
                    <select
                      value={matCategory}
                      onChange={(e) => setMatCategory(e.target.value)}
                      className="mt-1 block w-full h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                    >
                      {COST_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="self-end h-10 rounded-lg bg-brand-500 text-zinc-950 font-semibold px-3"
                  >
                    Dodaj
                  </button>
                  {matMessage && <p className="sm:col-span-6 text-yellow-300">{matMessage}</p>}
                </form>
              )}

              <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
                {materials.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 text-xs flex flex-wrap items-center justify-between gap-2 bg-zinc-900/40"
                  >
                    <div>
                      <div className="font-semibold text-zinc-100">
                        {m.material_type} — {m.quantity} {m.unit}
                      </div>
                      <div className="text-zinc-400">
                        Dostawca: {m.supplier || '—'} · Plan: {m.planned_delivery_date || '—'}
                      </div>
                    </div>
                    <select
                      value={m.status}
                      disabled={!canEditMat}
                      onChange={(e) => onUpdateMaterial(m.id, { status: e.target.value })}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                    >
                      {MATERIAL_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    {moneyReady && (
                      <MaterialCost
                        costs={costs.filter((c) => c.material_id === m.id)}
                        canAdd={canAddCost(normalizedRole)}
                        canDelete={canDeleteThisCost}
                        onAdd={(cost) =>
                          onAddCost(order.id, {
                            ...cost,
                            material_id: m.id,
                            description: m.material_type.slice(0, 500),
                            stage_key: 'zamowienie_materialow',
                          })
                        }
                        onDelete={onDeleteCost}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Produkcja równoległa: Warsztat spawalniczy (Spawanie + Szlifowanie) oraz Stolarnia */}
          {selectedStage === 'produkcja' && (
            <div className="space-y-4">
              <PermissionBadge
                editable={canEditStage(normalizedRole, 'produkcja')}
                hint="Warsztat spawalniczy (Spawanie / Szlifowanie) i Stolarnia działają równolegle."
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {[
                  {
                    key: PRODUCTION_TRACKS.SPAWANIE,
                    title: 'Warsztat spawalniczy — Spawanie',
                    hint: getStageEditorHint('produkcja', PRODUCTION_TRACKS.SPAWANIE),
                  },
                  {
                    key: PRODUCTION_TRACKS.SZLIFOWANIE,
                    title: 'Warsztat spawalniczy — Szlifowanie',
                    hint: getStageEditorHint('produkcja', PRODUCTION_TRACKS.SZLIFOWANIE),
                  },
                  {
                    key: PRODUCTION_TRACKS.STOLARNIA,
                    title: 'Stolarnia',
                    hint: getStageEditorHint('produkcja', PRODUCTION_TRACKS.STOLARNIA),
                  },
                ].map((block) => {
                  const t = trackDrafts[block.key] || {
                    track: block.key,
                    status: 'oczekuje',
                    responsible_user_id: '',
                    started_at: '',
                    finished_at: '',
                    notes: '',
                  };
                  const canEditTrack = canEditProductionTrack(normalizedRole, block.key);

                  return (
                    <div
                      key={block.key}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-zinc-100">{block.title}</h4>
                          <p className="text-[11px] text-zinc-400">{block.hint}</p>
                        </div>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded border ${
                            canEditTrack
                              ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
                              : 'border-zinc-700 text-zinc-400 bg-zinc-800'
                          }`}
                        >
                          {canEditTrack ? 'Edycja' : 'Podgląd'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <label className="space-y-1">
                          <span className="text-zinc-400">Status</span>
                          <select
                            value={t.status || 'oczekuje'}
                            disabled={!canEditTrack}
                            onChange={(e) =>
                              setTrackDrafts({
                                ...trackDrafts,
                                [block.key]: { ...t, status: e.target.value },
                              })
                            }
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                          >
                            {PRODUCTION_STATUSES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1">
                          <span className="text-zinc-400">Osoba odpowiedzialna</span>
                          <select
                            value={t.responsible_user_id || ''}
                            disabled={!canEditTrack}
                            onChange={(e) =>
                              setTrackDrafts({
                                ...trackDrafts,
                                [block.key]: { ...t, responsible_user_id: e.target.value || null },
                              })
                            }
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                          >
                            <option value="">— wybierz —</option>
                            {users.map((u) => (
                              <option key={u.user_id} value={u.user_id}>
                                {u.email}
                              </option>
                            ))}
                          </select>
                        </label>

                        <InputField
                          label="Data rozpoczęcia"
                          type="date"
                          value={t.started_at ? String(t.started_at).slice(0, 10) : ''}
                          disabled={!canEditTrack}
                          onChange={(v) =>
                            setTrackDrafts({
                              ...trackDrafts,
                              [block.key]: { ...t, started_at: v ? `${v}T08:00:00Z` : null },
                            })
                          }
                        />
                        <InputField
                          label="Data zakończenia"
                          type="date"
                          value={t.finished_at ? String(t.finished_at).slice(0, 10) : ''}
                          disabled={!canEditTrack}
                          onChange={(v) =>
                            setTrackDrafts({
                              ...trackDrafts,
                              [block.key]: { ...t, finished_at: v ? `${v}T16:00:00Z` : null },
                            })
                          }
                        />
                      </div>

                      <InputField
                        label="Uwagi"
                        multiline
                        value={t.notes || ''}
                        disabled={!canEditTrack}
                        onChange={(v) =>
                          setTrackDrafts({
                            ...trackDrafts,
                            [block.key]: { ...t, notes: v },
                          })
                        }
                      />

                      {canEditTrack && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onSaveProductionTrack(order.id, block.key, t);
                            setFeedback(`Zapisano etap: ${block.title}.`);
                          }}
                          className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-3 py-1.5 text-xs"
                        >
                          Zapisz {block.title}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. Malarnia */}
          {selectedStage === 'malarnia' && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
              <PermissionBadge
                editable={canEditProductionTrack(normalizedRole, PRODUCTION_TRACKS.MALARNIA)}
                hint={getStageEditorHint('malarnia', PRODUCTION_TRACKS.MALARNIA)}
              />
              {(() => {
                const mal = trackDrafts[PRODUCTION_TRACKS.MALARNIA] || {
                  track: PRODUCTION_TRACKS.MALARNIA,
                  status: 'oczekuje',
                  coating_color: '',
                  coating_type: '',
                  target_date: '',
                  notes: '',
                };
                const canEditMal = canEditProductionTrack(
                  normalizedRole,
                  PRODUCTION_TRACKS.MALARNIA
                );
                return (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="text-zinc-400">Status malowania</span>
                        <select
                          value={mal.status || 'oczekuje'}
                          disabled={!canEditMal}
                          onChange={(e) =>
                            setTrackDrafts({
                              ...trackDrafts,
                              malarnia: { ...mal, status: e.target.value },
                            })
                          }
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                        >
                          {PRODUCTION_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <InputField
                        label="Kolor (np. RAL 9005 mat)"
                        value={mal.coating_color || ''}
                        disabled={!canEditMal}
                        onChange={(v) =>
                          setTrackDrafts({
                            ...trackDrafts,
                            malarnia: { ...mal, coating_color: v },
                          })
                        }
                      />
                      <InputField
                        label="Rodzaj powłoki (np. proszkowa)"
                        value={mal.coating_type || ''}
                        disabled={!canEditMal}
                        onChange={(v) =>
                          setTrackDrafts({
                            ...trackDrafts,
                            malarnia: { ...mal, coating_type: v },
                          })
                        }
                      />
                      <InputField
                        label="Termin malarni"
                        type="date"
                        value={mal.target_date || ''}
                        disabled={!canEditMal}
                        onChange={(v) =>
                          setTrackDrafts({
                            ...trackDrafts,
                            malarnia: { ...mal, target_date: v },
                          })
                        }
                      />
                    </div>
                    <InputField
                      label="Uwagi malarni"
                      multiline
                      value={mal.notes || ''}
                      disabled={!canEditMal}
                      onChange={(v) =>
                        setTrackDrafts({
                          ...trackDrafts,
                          malarnia: { ...mal, notes: v },
                        })
                      }
                    />
                    {canEditMal && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onSaveProductionTrack(order.id, PRODUCTION_TRACKS.MALARNIA, mal);
                          setFeedback('Zapisano malarnię.');
                        }}
                        className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-2 text-xs"
                      >
                        Zapisz malarnię
                      </button>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* 8. Montaż */}
          {selectedStage === 'montaz' && (
            <form onSubmit={handleSaveStageForm} className="space-y-4">
              <PermissionBadge
                editable={canEditInstallSchedule}
                hint={getStageEditorHint('montaz')}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <InputField
                  label="Planowany tydzień montażu"
                  value={form.installation_week || ''}
                  disabled={!canEditInstallSchedule}
                  onChange={(v) => {
                    setForm({ ...form, installation_week: v });
                    setDirty(true);
                  }}
                />
                <InputField
                  label="Data montażu"
                  type="date"
                  value={form.installation_date || ''}
                  disabled={!canEditInstallSchedule}
                  onChange={(v) => {
                    setForm({
                      ...form,
                      installation_date: v,
                      installation_week: formatIsoWeek(v),
                    });
                    setDirty(true);
                  }}
                />
              </div>
              {canEditInstallSchedule && (
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-2 text-sm"
                >
                  Zapisz termin montażu
                </button>
              )}

              {isOrderDone(order) ? (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2">
                  <div className="text-sm font-semibold text-emerald-200">
                    ✓ Realizacja zakończona
                    {order.completed_at ? ` ${new Date(order.completed_at).toLocaleDateString('pl-PL')}` : ''}
                  </div>
                  {canEditStage(normalizedRole, 'montaz') && (
                    <button
                      type="button"
                      onClick={() =>
                        confirmLeave(() => {
                          if (window.confirm('Przywrócić zamówienie do montażu?')) {
                            onAdvanceStage(order.id, DONE_STAGE, 'montaz');
                          }
                        })
                      }
                      className="rounded-lg border border-zinc-600 px-3 py-2 text-xs text-zinc-200"
                    >
                      Przywróć do montażu
                    </button>
                  )}
                </div>
              ) : order.current_stage !== 'montaz' ? (
                <p className="text-xs text-zinc-500">
                  Realizację można zakończyć, gdy zamówienie jest na etapie Montaż.
                </p>
              ) : (
                canEditStage(normalizedRole, 'montaz') && (
                  <button
                    type="button"
                    onClick={() =>
                      confirmLeave(() => {
                        const noAmount = Number(order.quote_amount_net)
                          ? ''
                          : '\n\nUwaga: brak kwoty wyceny, więc zamówienie nie liczy się do przychodu.';
                        const question = `Zakończyć realizację? Zamówienie trafi do folderu Zrealizowane.${noAmount}`;
                        if (window.confirm(question)) onAdvanceStage(order.id, 'montaz', DONE_STAGE);
                      })
                    }
                    className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-4 py-3 text-sm"
                  >
                    ✓ Zakończ realizację
                  </button>
                )
              )}
            </form>
          )}

          {/* Komentarze etapowe (numerowane, bez edycji, usuwanie tylko dla admin) */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-zinc-100">
                Komentarze do etapu: {selectedStage} ({stageComments.length})
              </h3>
              <span className="text-[11px] text-zinc-400">
                Brak edycji · Usuwanie: wyłącznie Administrator
              </span>
            </div>

            {canAddComment(normalizedRole) && (
              <form onSubmit={handleCommentSubmit} className="flex gap-2">
                <input
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Dodaj komentarz do tego etapu..."
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-2 text-xs"
                >
                  Dodaj
                </button>
              </form>
            )}

            <div className="space-y-2">
              {stageComments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-zinc-400">
                      <span className="font-mono text-brand-400 font-bold">#{c.seq_no}</span> ·{' '}
                      <span className="text-zinc-200">{c.author_email}</span> ·{' '}
                      <span>{String(c.created_at || '').slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <div className="text-zinc-100 whitespace-pre-wrap">{c.body}</div>
                  </div>
                  {canDeleteComment(normalizedRole) && (
                    <button
                      type="button"
                      onClick={() => onDeleteComment(c.id)}
                      className="text-red-400 hover:text-red-300 shrink-0"
                    >
                      Usuń
                    </button>
                  )}
                </div>
              ))}
              {stageComments.length === 0 && (
                <div className="text-xs text-zinc-500">Brak komentarzy dla tego etapu.</div>
              )}
            </div>
          </section>

          {canDeleteOrder(order) && (
            <button
              type="button"
              onClick={() => onDeleteOrder(order)}
              className="w-full rounded-lg border border-red-500/50 text-red-300 py-2.5 text-sm"
            >
              Usuń zamówienie
            </button>
          )}

          {/* Rejestr zmian terminów i historia zmian */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
              <h3 className="text-sm font-bold text-zinc-100">Zmiany terminów</h3>
              <div className="divide-y divide-zinc-800 text-xs">
                {scheduleChanges.map((sc) => (
                  <div key={sc.id} className="py-2 space-y-0.5">
                    <div className="text-zinc-300 font-medium">
                      {sc.schedule_type}: {sc.old_value || '—'} → {sc.new_value}
                    </div>
                    <div className="text-zinc-400">Powód: {sc.reason}</div>
                    <div className="text-[11px] text-zinc-500">
                      {sc.changed_by_email} · {String(sc.created_at || '').slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                ))}
                {scheduleChanges.length === 0 && (
                  <div className="py-2 text-zinc-500">Brak zmian terminów.</div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
              <h3 className="text-sm font-bold text-zinc-100">Historia zmian</h3>
              <div className="divide-y divide-zinc-800 text-xs">
                {history.map((h) => (
                  <div key={h.id} className="py-2 space-y-0.5">
                    <div className="text-zinc-300">
                      <span className="font-mono text-brand-400">{h.stage_key}</span> ·{' '}
                      <span>{h.field_name}</span>
                    </div>
                    <div className="text-zinc-400">
                      {h.old_value || '—'} → {h.new_value || '—'}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {h.changed_by_email} · {String(h.created_at || '').slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                ))}
                {history.length === 0 && (
                  <div className="py-2 text-zinc-500">Brak wpisów w historii zmian.</div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Modal zmiany terminu z obowiązkowym powodem */}
      {scheduleModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleScheduleModalSubmit}
            className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5 space-y-3"
          >
            <h3 className="text-base font-bold text-zinc-100">
              Zmiana terminu ({scheduleModal.type})
            </h3>
            <InputField
              label="Nowa data"
              type="date"
              value={scheduleModal.value}
              onChange={(v) => setScheduleModal({ ...scheduleModal, value: v })}
            />
            <InputField
              label="Powód zmiany (wymagany)"
              multiline
              value={scheduleModal.reason}
              onChange={(v) => setScheduleModal({ ...scheduleModal, reason: v })}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setScheduleModal(null)}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="rounded-lg bg-brand-500 text-zinc-950 font-semibold px-4 py-1.5 text-xs"
              >
                Zapisz termin
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function InputField({ label, value, onChange, disabled, type = 'text', multiline = false }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {multiline ? (
        <textarea
          rows={2}
          value={value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:bg-zinc-900 disabled:text-zinc-500 px-3 py-2 text-xs text-zinc-100 focus:border-brand-500 focus:outline-none"
        />
      ) : (
        <input
          type={type}
          value={value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:bg-zinc-900 disabled:text-zinc-500 px-3 py-2 text-xs text-zinc-100 focus:border-brand-500 focus:outline-none"
        />
      )}
    </label>
  );
}
