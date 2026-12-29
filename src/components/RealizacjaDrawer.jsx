import React, { useEffect, useMemo, useState } from 'react';
import {
  PHOTO_CATEGORIES,
  canEditSection,
  getLockReason,
  validatePhonePL,
  validatePositiveNumber,
} from '../lib/permissions';

const TABS = [
  { id: 'basic', label: '1. Podstawowe' },
  { id: 'dimensions', label: '2. Wymiary i projekt' },
  { id: 'steel', label: '3. Stal' },
  { id: 'wood', label: '4. Drewno' },
  { id: 'pricing', label: '5. Wycena i płatności' },
  { id: 'photos', label: '6. Zdjęcia miejsca' },
  { id: 'files', label: '7. Pliki i historia' },
];

function LockBanner({ section, role }) {
  if (canEditSection(role, section)) return null;
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
      {getLockReason(section)}
    </div>
  );
}

function SectionActions({ editing, dirty, onEdit, onCancel, onSave, disabled }) {
  if (disabled) return null;
  if (!editing) {
    return (
      <button
        type="button"
        onClick={onEdit}
        className="rounded-lg border border-orange-500/50 bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 px-3 py-1.5 text-xs font-semibold"
      >
        Edytuj sekcję
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
      >
        Anuluj
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={!dirty}
        className="rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-zinc-950 font-semibold px-3 py-1.5 text-xs"
      >
        Zapisz
      </button>
    </div>
  );
}

export function RealizacjaDrawer({
  order,
  role,
  pipelines,
  pricingItems = [],
  photos = [],
  files = [],
  notes = [],
  history = [],
  onClose,
  onSaveSection,
  onSavePricingItems,
  onAddNote,
  onUploadPhoto,
  onDeletePhoto,
  onUploadFile,
}) {
  const [activeTab, setActiveTab] = useState('basic');
  const [editingSection, setEditingSection] = useState(null);
  const [form, setForm] = useState(order || {});
  const [pricingDraft, setPricingDraft] = useState(pricingItems);
  const [noteText, setNoteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [photoCat, setPhotoCat] = useState(PHOTO_CATEGORIES[0]);
  const [photoDesc, setPhotoDesc] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  useEffect(() => {
    setForm(order || {});
    setEditingSection(null);
    setErrorMsg('');
  }, [order]);

  useEffect(() => {
    setPricingDraft(pricingItems);
  }, [pricingItems]);

  const isDirty = useMemo(() => {
    if (!editingSection || !order) return false;
    if (editingSection === 'pricing') {
      return (
        JSON.stringify(pricingDraft) !== JSON.stringify(pricingItems) ||
        Number(form.advance_paid || 0) !== Number(order.advance_paid || 0) ||
        String(form.stage_settlement_notes || '') !== String(order.stage_settlement_notes || '')
      );
    }
    return JSON.stringify(form) !== JSON.stringify(order);
  }, [editingSection, form, order, pricingDraft, pricingItems]);

  useEffect(() => {
    function handleBeforeUnload(e) {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  if (!order) return null;

  function confirmDiscardIfDirty(action) {
    if (isDirty) {
      const ok = window.confirm(
        'Masz niezapisane zmiany w formularzu. Czy na pewno chcesz opuścić tę sekcję bez zapisu?'
      );
      if (!ok) return;
    }
    setEditingSection(null);
    setForm(order);
    setPricingDraft(pricingItems);
    setErrorMsg('');
    action?.();
  }

  async function handleSaveOrderSection(sectionKey) {
    setErrorMsg('');
    if (sectionKey === 'basic') {
      if (!form.title?.trim() || !form.city?.trim() || !form.address?.trim()) {
        setErrorMsg('Uzupełnij nazwę zlecenia, miejscowość i adres.');
        return;
      }
      if (!validatePhonePL(form.client_phone)) {
        setErrorMsg('Nieprawidłowy format telefonu klienta.');
        return;
      }
    }
    if (sectionKey === 'dimensions') {
      for (const field of [
        'floor_height_cm',
        'opening_width_cm',
        'opening_length_cm',
        'slab_thickness_cm',
        'steps_count',
      ]) {
        if (!validatePositiveNumber(form[field], { allowZero: false })) {
          setErrorMsg('Wymiary i liczba stopni muszą być liczbami większymi od zera.');
          return;
        }
      }
    }
    await onSaveSection(order.id, sectionKey, order, form);
    setEditingSection(null);
  }

  async function handleSavePricing() {
    setErrorMsg('');
    if (!validatePositiveNumber(form.advance_paid, { allowZero: true })) {
      setErrorMsg('Zaliczka musi być poprawną kwotą >= 0.');
      return;
    }
    await onSavePricingItems(order.id, pricingDraft, {
      vat_rate: Number(form.vat_rate ?? 23),
      advance_paid: Number(form.advance_paid ?? 0),
      stage_settlement_notes: form.stage_settlement_notes || '',
    });
    setEditingSection(null);
  }

  const netSum = pricingDraft.reduce(
    (sum, row) => sum + Number(row.qty || 0) * Number(row.unit_price || 0),
    0
  );
  const vatRate = Number(form.vat_rate ?? 23);
  const grossSum = netSum * (1 + vatRate / 100);
  const balanceDue = grossSum - Number(form.advance_paid || 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="w-full lg:max-w-3xl h-full bg-zinc-950 border-l border-zinc-800 flex flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800 bg-zinc-900">
          <div>
            <div className="text-xs font-mono text-orange-400">{order.order_number}</div>
            <h2 className="text-base font-bold text-zinc-100">
              {order.client_name || order.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => confirmDiscardIfDirty(onClose)}
            className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
          >
            Zamknij
          </button>
        </div>

        <div className="flex overflow-x-auto border-b border-zinc-800 bg-zinc-900/50 px-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => confirmDiscardIfDirty(() => setActiveTab(t.id))}
              className={`px-3 py-2.5 text-xs whitespace-nowrap border-b-2 transition ${
                activeTab === t.id
                  ? 'border-orange-500 text-orange-400 font-semibold'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {activeTab === 'basic' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-100">Dane podstawowe</h3>
                <SectionActions
                  editing={editingSection === 'basic'}
                  dirty={isDirty}
                  disabled={!canEditSection(role, 'basic')}
                  onEdit={() => setEditingSection('basic')}
                  onCancel={() => confirmDiscardIfDirty()}
                  onSave={() => handleSaveOrderSection('basic')}
                />
              </div>
              <LockBanner section="basic" role={role} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <Field label="Numer zlecenia" value={form.order_number} disabled />
                <Field
                  label="Nazwa / zakres skrótowy"
                  value={form.title}
                  disabled={editingSection !== 'basic'}
                  onChange={(v) => setForm({ ...form, title: v })}
                />
                <Field
                  label="Miejscowość"
                  value={form.city}
                  disabled={editingSection !== 'basic'}
                  onChange={(v) => setForm({ ...form, city: v })}
                />
                <Field
                  label="Adres"
                  value={form.address}
                  disabled={editingSection !== 'basic'}
                  onChange={(v) => setForm({ ...form, address: v })}
                />
                <Field
                  label="Termin realizacji"
                  type="date"
                  value={form.deadline_date || ''}
                  disabled={editingSection !== 'basic'}
                  onChange={(v) => setForm({ ...form, deadline_date: v })}
                />
                <Field
                  label="Status ogólny"
                  value={form.status_general}
                  disabled={editingSection !== 'basic'}
                  onChange={(v) => setForm({ ...form, status_general: v })}
                />
              </div>
            </div>
          )}

          {activeTab === 'dimensions' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-100">Wymiary i projekt</h3>
                <SectionActions
                  editing={editingSection === 'dimensions'}
                  dirty={isDirty}
                  disabled={!canEditSection(role, 'dimensions')}
                  onEdit={() => setEditingSection('dimensions')}
                  onCancel={() => confirmDiscardIfDirty()}
                  onSave={() => handleSaveOrderSection('dimensions')}
                />
              </div>
              <LockBanner section="dimensions" role={role} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <Field
                  label="Wysokość kondygnacji (cm)"
                  type="number"
                  value={form.floor_height_cm ?? ''}
                  disabled={editingSection !== 'dimensions'}
                  onChange={(v) => setForm({ ...form, floor_height_cm: v })}
                />
                <Field
                  label="Szerokość otworu (cm)"
                  type="number"
                  value={form.opening_width_cm ?? ''}
                  disabled={editingSection !== 'dimensions'}
                  onChange={(v) => setForm({ ...form, opening_width_cm: v })}
                />
                <Field
                  label="Długość otworu (cm)"
                  type="number"
                  value={form.opening_length_cm ?? ''}
                  disabled={editingSection !== 'dimensions'}
                  onChange={(v) => setForm({ ...form, opening_length_cm: v })}
                />
                <Field
                  label="Grubość stropu (cm)"
                  type="number"
                  value={form.slab_thickness_cm ?? ''}
                  disabled={editingSection !== 'dimensions'}
                  onChange={(v) => setForm({ ...form, slab_thickness_cm: v })}
                />
                <Field
                  label="Liczba stopni"
                  type="number"
                  value={form.steps_count ?? ''}
                  disabled={editingSection !== 'dimensions'}
                  onChange={(v) => setForm({ ...form, steps_count: v })}
                />
              </div>
              <Field
                label="Uwagi pomiarowe"
                multiline
                value={form.measurement_notes || ''}
                disabled={editingSection !== 'dimensions'}
                onChange={(v) => setForm({ ...form, measurement_notes: v })}
              />
            </div>
          )}

          {activeTab === 'steel' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-orange-400">Sekcja stalowa</h3>
                <SectionActions
                  editing={editingSection === 'steel'}
                  dirty={isDirty}
                  disabled={!canEditSection(role, 'steel')}
                  onEdit={() => setEditingSection('steel')}
                  onCancel={() => confirmDiscardIfDirty()}
                  onSave={() => handleSaveOrderSection('steel')}
                />
              </div>
              <LockBanner section="steel" role={role} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <SelectField
                  label="Status stali (niezależny)"
                  value={form.steel_status}
                  options={(pipelines.stal || []).map((p) => p.label)}
                  disabled={editingSection !== 'steel'}
                  onChange={(v) => setForm({ ...form, steel_status: v })}
                />
                <Field
                  label="Typ konstrukcji"
                  value={form.steel_construction || ''}
                  disabled={editingSection !== 'steel'}
                  onChange={(v) => setForm({ ...form, steel_construction: v })}
                />
                <Field
                  label="Profile"
                  value={form.steel_profiles || ''}
                  disabled={editingSection !== 'steel'}
                  onChange={(v) => setForm({ ...form, steel_profiles: v })}
                />
                <Field
                  label="Blachy"
                  value={form.steel_sheets || ''}
                  disabled={editingSection !== 'steel'}
                  onChange={(v) => setForm({ ...form, steel_sheets: v })}
                />
                <Field
                  label="Balustrada"
                  value={form.steel_balustrade || ''}
                  disabled={editingSection !== 'steel'}
                  onChange={(v) => setForm({ ...form, steel_balustrade: v })}
                />
                <Field
                  label="Wykończenie / malowanie"
                  value={form.steel_finish || ''}
                  disabled={editingSection !== 'steel'}
                  onChange={(v) => setForm({ ...form, steel_finish: v })}
                />
              </div>
              <Field
                label="Notatki wspólnika od stali"
                multiline
                value={form.steel_notes || ''}
                disabled={editingSection !== 'steel'}
                onChange={(v) => setForm({ ...form, steel_notes: v })}
              />
            </div>
          )}

          {activeTab === 'wood' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-amber-400">Sekcja drewniana</h3>
                <SectionActions
                  editing={editingSection === 'wood'}
                  dirty={isDirty}
                  disabled={!canEditSection(role, 'wood')}
                  onEdit={() => setEditingSection('wood')}
                  onCancel={() => confirmDiscardIfDirty()}
                  onSave={() => handleSaveOrderSection('wood')}
                />
              </div>
              <LockBanner section="wood" role={role} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <SelectField
                  label="Status drewna (niezależny)"
                  value={form.wood_status}
                  options={(pipelines.drewno || []).map((p) => p.label)}
                  disabled={editingSection !== 'wood'}
                  onChange={(v) => setForm({ ...form, wood_status: v })}
                />
                <Field
                  label="Gatunek"
                  value={form.wood_species || ''}
                  disabled={editingSection !== 'wood'}
                  onChange={(v) => setForm({ ...form, wood_species: v })}
                />
                <Field
                  label="Klasa"
                  value={form.wood_grade || ''}
                  disabled={editingSection !== 'wood'}
                  onChange={(v) => setForm({ ...form, wood_grade: v })}
                />
                <Field
                  label="Grubość (mm)"
                  type="number"
                  value={form.wood_thickness_mm ?? ''}
                  disabled={editingSection !== 'wood'}
                  onChange={(v) => setForm({ ...form, wood_thickness_mm: v })}
                />
                <Field
                  label="Liczba stopni"
                  type="number"
                  value={form.wood_steps_count ?? ''}
                  disabled={editingSection !== 'wood'}
                  onChange={(v) => setForm({ ...form, wood_steps_count: v })}
                />
                <Field
                  label="Wybarwienie i zabezpieczenie"
                  value={form.wood_finish || ''}
                  disabled={editingSection !== 'wood'}
                  onChange={(v) => setForm({ ...form, wood_finish: v })}
                />
              </div>
              <Field
                label="Notatki wspólnika od drewna"
                multiline
                value={form.wood_notes || ''}
                disabled={editingSection !== 'wood'}
                onChange={(v) => setForm({ ...form, wood_notes: v })}
              />
            </div>
          )}

          {activeTab === 'pricing' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-100">Wycena i płatności</h3>
                <SectionActions
                  editing={editingSection === 'pricing'}
                  dirty={isDirty}
                  disabled={!canEditSection(role, 'pricing')}
                  onEdit={() => setEditingSection('pricing')}
                  onCancel={() => confirmDiscardIfDirty()}
                  onSave={handleSavePricing}
                />
              </div>
              <LockBanner section="pricing" role={role} />

              <div className="space-y-2">
                {pricingDraft.map((row, idx) => (
                  <div key={row.id || idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      value={row.name}
                      disabled={editingSection !== 'pricing'}
                      onChange={(e) => {
                        const next = [...pricingDraft];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setPricingDraft(next);
                      }}
                      placeholder="Pozycja wyceny"
                      className="col-span-6 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <input
                      type="number"
                      value={row.qty}
                      disabled={editingSection !== 'pricing'}
                      onChange={(e) => {
                        const next = [...pricingDraft];
                        next[idx] = { ...next[idx], qty: e.target.value };
                        setPricingDraft(next);
                      }}
                      placeholder="Ilość"
                      className="col-span-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <input
                      type="number"
                      value={row.unit_price}
                      disabled={editingSection !== 'pricing'}
                      onChange={(e) => {
                        const next = [...pricingDraft];
                        next[idx] = { ...next[idx], unit_price: e.target.value };
                        setPricingDraft(next);
                      }}
                      placeholder="Cena j."
                      className="col-span-3 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    {editingSection === 'pricing' && (
                      <button
                        type="button"
                        onClick={() =>
                          setPricingDraft(pricingDraft.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 text-xs text-red-400 hover:text-red-300"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                {editingSection === 'pricing' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPricingDraft([...pricingDraft, { name: '', qty: 1, unit_price: 0 }])
                    }
                    className="text-xs text-orange-400 hover:underline"
                  >
                    + Dodaj pozycję wyceny
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 text-xs">
                <div>
                  <div className="text-zinc-400">Suma netto</div>
                  <div className="text-sm font-bold text-zinc-100">{netSum.toFixed(2)} zł</div>
                </div>
                <div>
                  <div className="text-zinc-400">VAT ({vatRate}%)</div>
                  <div className="text-sm font-bold text-zinc-100">
                    {(grossSum - netSum).toFixed(2)} zł
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400">Brutto</div>
                  <div className="text-sm font-bold text-orange-400">{grossSum.toFixed(2)} zł</div>
                </div>
                <div>
                  <div className="text-zinc-400">Do dopłaty</div>
                  <div className="text-sm font-bold text-zinc-100">{balanceDue.toFixed(2)} zł</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <Field
                  label="Zaliczka wpłacona (zł)"
                  type="number"
                  value={form.advance_paid ?? 0}
                  disabled={editingSection !== 'pricing'}
                  onChange={(v) => setForm({ ...form, advance_paid: v })}
                />
                <Field
                  label="Rozliczenie etapów"
                  value={form.stage_settlement_notes || ''}
                  disabled={editingSection !== 'pricing'}
                  onChange={(v) => setForm({ ...form, stage_settlement_notes: v })}
                />
              </div>
            </div>
          )}

          {activeTab === 'photos' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 space-y-2">
                <div className="text-xs font-semibold text-zinc-200">
                  Wgraj zdjęcia miejsca (JPG, PNG, HEIC)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={photoCat}
                    onChange={(e) => setPhotoCat(e.target.value)}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                  >
                    {PHOTO_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    value={photoDesc}
                    onChange={(e) => setPhotoDesc(e.target.value)}
                    placeholder="Opis zdjęcia"
                    className="sm:col-span-2 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                  />
                </div>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif"
                  onChange={async (e) => {
                    const filesList = Array.from(e.target.files || []);
                    if (!filesList.length) return;
                    setUploadProgress(15);
                    try {
                      await onUploadPhoto(order.id, filesList, photoCat, photoDesc, setUploadProgress);
                      setPhotoDesc('');
                    } finally {
                      setTimeout(() => setUploadProgress(0), 600);
                    }
                  }}
                  className="text-xs text-zinc-300"
                />
                {uploadProgress > 0 && (
                  <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-orange-500 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {photos.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxPhoto(p)}
                      className="aspect-video w-full bg-zinc-950 overflow-hidden"
                    >
                      <img
                        src={p.preview_url}
                        alt={p.description || p.category}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="p-2 text-xs space-y-1">
                      <div className="font-medium text-orange-400">{p.category}</div>
                      <div className="text-zinc-300 line-clamp-2">{p.description || '—'}</div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>{String(p.created_at || '').slice(0, 10)}</span>
                        {(role === 'admin' || role === 'biuro') && (
                          <button
                            type="button"
                            onClick={() => onDeletePhoto(p)}
                            className="text-red-400 hover:text-red-300"
                          >
                            Usuń
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-100">Pliki i dokumenty</h3>
                {canEditSection(role, 'files') && (
                  <input
                    type="file"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadFile(order.id, f, 'projekt');
                    }}
                    className="text-xs text-zinc-300"
                  />
                )}
                <ul className="divide-y divide-zinc-800 text-xs">
                  {files.map((f) => (
                    <li key={f.id} className="py-2 flex justify-between text-zinc-200">
                      <span>
                        [{f.doc_type}] {f.file_name}
                      </span>
                      <span className="text-zinc-500">{String(f.created_at || '').slice(0, 10)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-100">Notatki realizacji</h3>
                <div className="flex gap-2">
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Dodaj notatkę do tej realizacji..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!noteText.trim()) return;
                      await onAddNote(order.id, noteText.trim());
                      setNoteText('');
                    }}
                    className="rounded-lg bg-orange-500 text-zinc-950 font-semibold px-3 py-2 text-xs"
                  >
                    Dodaj
                  </button>
                </div>
                <div className="space-y-1.5">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 text-xs text-zinc-200"
                    >
                      <div className="text-[11px] text-zinc-500">
                        {n.scope} · {String(n.created_at || '').slice(0, 16).replace('T', ' ')}
                      </div>
                      <div className="mt-1">{n.body}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-100">Historia zmian</h3>
                <div className="divide-y divide-zinc-800 text-xs">
                  {history.map((h) => (
                    <div key={h.id} className="py-2">
                      <div className="text-zinc-400">
                        {String(h.created_at || '').slice(0, 16).replace('T', ' ')} ·{' '}
                        <span className="text-zinc-200">{h.changed_by_email}</span> · {h.section}
                      </div>
                      <div className="text-zinc-300">
                        <span className="font-mono text-orange-400">{h.field_name}</span>:{' '}
                        <span className="line-through text-zinc-500">{h.old_value || '—'}</span> →{' '}
                        <span className="text-emerald-300">{h.new_value || '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <img
            src={lightboxPhoto.preview_url}
            alt={lightboxPhoto.description || 'Podgląd zdjęcia'}
            className="max-h-[90vh] max-w-[95vw] rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, disabled, type = 'text', multiline = false }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {multiline ? (
        <textarea
          rows={3}
          value={value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 disabled:bg-zinc-950 disabled:text-zinc-400 px-3 py-2 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
        />
      ) : (
        <input
          type={type}
          value={value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 disabled:bg-zinc-950 disabled:text-zinc-400 px-3 py-2 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
        />
      )}
    </label>
  );
}

function SelectField({ label, value, options, onChange, disabled }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-zinc-400">{label}</span>
      <select
        value={value || ''}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)}
        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 disabled:bg-zinc-950 disabled:text-zinc-400 px-3 py-2 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}
