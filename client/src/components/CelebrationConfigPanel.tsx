import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Layers,
  Pencil,
  Plus,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  CelebrationAddonConfig,
  CelebrationDurationConfig,
  CelebrationExperienceConfig,
  CelebrationPricing,
} from '../types';
import { formatARS } from '../lib/format';

type ConfigSubTab = 'invitados' | 'duraciones' | 'propuestas' | 'opcionales';

interface CelebrationConfigPanelProps {
  token: string;
  onToast: (msg: string) => void;
}

export function CelebrationConfigPanel({ token, onToast }: CelebrationConfigPanelProps) {
  const [subTab, setSubTab] = useState<ConfigSubTab>('invitados');
  const [config, setConfig] = useState<CelebrationPricing | null>(null);
  const [loading, setLoading] = useState(true);

  // 1. Guest settings form
  const [minGuests, setMinGuests] = useState('6');
  const [maxGuests, setMaxGuests] = useState('30');
  const [defaultGuests, setDefaultGuests] = useState('12');
  const [savingGuests, setSavingGuests] = useState(false);

  // 2. Duration modal state
  const [durModal, setDurModal] = useState<{
    id: number | null;
    name: string;
    hours: string;
    shortDescription: string;
    priceAdjustmentArs: string;
    active: boolean;
  } | null>(null);

  // 3. Experience modal state
  const [expModal, setExpModal] = useState<{
    id: number | null;
    title: string;
    description: string;
    included: boolean;
    extraPerPersonArs: string;
    active: boolean;
  } | null>(null);

  // 4. Addon modal state
  const [addonModal, setAddonModal] = useState<{
    id: number | null;
    title: string;
    description: string;
    type: 'per_person' | 'flat';
    priceArs: string;
    active: boolean;
  } | null>(null);

  async function loadConfig() {
    setLoading(true);
    try {
      const data = await api.adminCelebrationConfig(token);
      setConfig(data);
      setMinGuests(String(data.minGuests));
      setMaxGuests(String(data.maxGuests));
      setDefaultGuests(String(data.defaultGuests));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No pudimos cargar la configuración.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // --- 1. Save Guest Slider Settings ---
  async function handleSaveGuests(e: FormEvent) {
    e.preventDefault();
    setSavingGuests(true);
    try {
      const res = await api.adminUpdateGuestSettings(token, {
        minGuests: Number(minGuests),
        maxGuests: Number(maxGuests),
        defaultGuests: Number(defaultGuests),
      });
      setMinGuests(String(res.minGuests));
      setMaxGuests(String(res.maxGuests));
      setDefaultGuests(String(res.defaultGuests));
      onToast('Rango de invitados guardado y actualizado en /celebraciones.');
      await loadConfig();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error guardando cantidad de invitados.');
    } finally {
      setSavingGuests(false);
    }
  }

  // --- 2. Durations CRUD ---
  async function handleSaveDuration(e: FormEvent) {
    e.preventDefault();
    if (!durModal) return;
    try {
      const payload = {
        name: durModal.name,
        hours: Number(durModal.hours) || 2.5,
        shortDescription: durModal.shortDescription,
        priceAdjustmentArs: Math.max(0, Number(durModal.priceAdjustmentArs) || 0),
        active: durModal.active,
      };
      const res = durModal.id
        ? await api.adminUpdateDuration(token, durModal.id, payload)
        : await api.adminCreateDuration(token, payload);
      setConfig(res.config);
      setDurModal(null);
      onToast(durModal.id ? 'Duración actualizada.' : 'Nueva duración creada.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error guardando duración.');
    }
  }

  async function toggleDurationActive(d: CelebrationDurationConfig) {
    const res = await api.adminUpdateDuration(token, d.id, { active: !d.active });
    setConfig(res.config);
    onToast(d.active ? 'Duración desactivada.' : 'Duración activada.');
  }

  async function deleteDuration(d: CelebrationDurationConfig) {
    if (!window.confirm(`¿Eliminar la duración "${d.name}"?`)) return;
    const res = await api.adminDeleteDuration(token, d.id);
    setConfig(res.config);
    onToast('Duración eliminada.');
  }

  // --- 3. Ceramic Experiences CRUD + Reorder ---
  async function handleSaveExperience(e: FormEvent) {
    e.preventDefault();
    if (!expModal) return;
    try {
      const payload = {
        title: expModal.title,
        description: expModal.description,
        included: expModal.included,
        extraPerPersonArs: expModal.included
          ? 0
          : Math.max(0, Number(expModal.extraPerPersonArs) || 0),
        active: expModal.active,
      };
      const res = expModal.id
        ? await api.adminUpdateExperience(token, expModal.id, payload)
        : await api.adminCreateExperience(token, payload);
      setConfig(res.config);
      setExpModal(null);
      onToast(expModal.id ? 'Propuesta cerámica actualizada.' : 'Nueva propuesta cerámica creada.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error guardando propuesta cerámica.');
    }
  }

  async function toggleExperienceActive(ex: CelebrationExperienceConfig) {
    const res = await api.adminUpdateExperience(token, ex.dbId, { active: !ex.active });
    setConfig(res.config);
    onToast(ex.active ? 'Propuesta desactivada.' : 'Propuesta activada.');
  }

  async function moveExperience(index: number, direction: -1 | 1) {
    if (!config) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= config.experiences.length) return;
    const list = [...config.experiences];
    const [moved] = list.splice(index, 1);
    list.splice(nextIndex, 0, moved);
    const orderedIds = list.map((item) => item.dbId);
    const res = await api.adminReorderExperiences(token, orderedIds);
    setConfig(res.config);
    onToast('Orden actualizado.');
  }

  async function deleteExperience(ex: CelebrationExperienceConfig) {
    if (!window.confirm(`¿Eliminar la propuesta "${ex.title}"?`)) return;
    const res = await api.adminDeleteExperience(token, ex.dbId);
    setConfig(res.config);
    onToast('Propuesta cerámica eliminada.');
  }

  // --- 4. Optional Add-ons CRUD ---
  async function handleSaveAddon(e: FormEvent) {
    e.preventDefault();
    if (!addonModal) return;
    try {
      const payload = {
        title: addonModal.title,
        description: addonModal.description,
        type: addonModal.type,
        priceArs: Math.max(0, Number(addonModal.priceArs) || 0),
        active: addonModal.active,
      };
      const res = addonModal.id
        ? await api.adminUpdateAddon(token, addonModal.id, payload)
        : await api.adminCreateAddon(token, payload);
      setConfig(res.config);
      setAddonModal(null);
      onToast(addonModal.id ? 'Opcional actualizado.' : 'Nuevo opcional creado.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error guardando opcional.');
    }
  }

  async function toggleAddonActive(a: CelebrationAddonConfig) {
    const res = await api.adminUpdateAddon(token, a.dbId, { active: !a.active });
    setConfig(res.config);
    onToast(a.active ? 'Opcional desactivado.' : 'Opcional activado.');
  }

  async function deleteAddon(a: CelebrationAddonConfig) {
    if (!window.confirm(`¿Eliminar el opcional "${a.title}"?`)) return;
    const res = await api.adminDeleteAddon(token, a.dbId);
    setConfig(res.config);
    onToast('Opcional eliminado.');
  }

  if (loading && !config) {
    return <div className="mt-6 h-64 animate-pulse rounded-3xl bg-white" />;
  }

  const previewMin = Math.max(1, Number(minGuests) || 1);
  const previewMax = Math.max(previewMin, Number(maxGuests) || previewMin);
  const previewDef = Math.min(previewMax, Math.max(previewMin, Number(defaultGuests) || previewMin));

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-3xl border border-[#C9E6E0] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
              Configurador Dinámico de /celebraciones
            </span>
            <h2 className="mt-1 font-display text-3xl font-semibold text-[#1F2726]">
              Configuración Celebraciones
            </h2>
            <p className="text-xs text-[#546B66]">
              Editá las 4 secciones del cotizador de Celebraciones. Todo se guarda en SQLite y
              recalcula el presupuesto en vivo en la web pública.
            </p>
          </div>
        </div>

        {/* 4 Sub-tabs */}
        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              id: 'invitados' as const,
              label: '1. Cantidad de Invitados',
              icon: Users,
              count: `${config?.minGuests ?? 6}–${config?.maxGuests ?? 30}`,
            },
            {
              id: 'duraciones' as const,
              label: '2. Duraciones',
              icon: Clock,
              count: `${config?.durations.length ?? 0}`,
            },
            {
              id: 'propuestas' as const,
              label: '3. Propuestas Cerámicas',
              icon: Layers,
              count: `${config?.experiences.length ?? 0}`,
            },
            {
              id: 'opcionales' as const,
              label: '4. Opcionales y Detalles',
              icon: Sparkles,
              count: `${config?.addons.length ?? 0}`,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left text-xs font-semibold transition ${
                  active
                    ? 'border-[#5B8C83] bg-[#EBF6F3] text-[#1F2726] ring-1 ring-[#5B8C83]'
                    : 'border-[#E6DFD5] bg-[#FAF8F4] text-[#4A5755] hover:bg-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4 text-[#5B8C83]" />
                  {t.label}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-[#395D56] border border-[#DFDDD6]">
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: CANTIDAD DE INVITADOS */}
      {subTab === 'invitados' && (
        <form
          onSubmit={handleSaveGuests}
          className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs space-y-6"
        >
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-[#5B8C83]" />
            <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
              Configuración del Slider de Invitados
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-[#546B66]">Cantidad mínima *</label>
              <input
                type="number"
                min={1}
                max={200}
                required
                value={minGuests}
                onChange={(e) => setMinGuests(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm font-semibold focus:border-[#5B8C83] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#546B66]">Cantidad máxima *</label>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={maxGuests}
                onChange={(e) => setMaxGuests(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm font-semibold focus:border-[#5B8C83] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#546B66]">Valor por defecto *</label>
              <input
                type="number"
                min={previewMin}
                max={previewMax}
                required
                value={defaultGuests}
                onChange={(e) => setDefaultGuests(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm font-semibold focus:border-[#5B8C83] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Live Preview */}
          <div className="rounded-2xl border border-[#EFECE6] bg-[#FAF8F4] p-5">
            <div className="flex items-center justify-between text-xs text-[#546B66]">
              <span>Vista previa en la web</span>
              <span className="font-semibold text-[#1F2726]">
                Inicio automático en {previewDef} personas
              </span>
            </div>
            <input
              type="range"
              disabled
              min={previewMin}
              max={previewMax}
              value={previewDef}
              className="mt-3 w-full accent-[#5B8C83]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#6B7A77]">
              <span>Mín. {previewMin} personas</span>
              <span>Máx. {previewMax} personas</span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingGuests}
              className="inline-flex items-center gap-2 rounded-full bg-[#1F2726] px-6 py-3 text-xs font-semibold text-white hover:bg-[#324240] disabled:opacity-50"
            >
              <Save className="h-4 w-4 text-[#C9E6E0]" />
              {savingGuests ? 'Guardando...' : 'Guardar Configuración de Invitados'}
            </button>
          </div>
        </form>
      )}

      {/* SUB-TAB 2: DURACIONES */}
      {subTab === 'duraciones' && (
        <div className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
                Duraciones de la Experiencia
              </h3>
              <p className="text-xs text-[#546B66]">
                Cada duración suma su ajuste de precio (ARS por persona) al valor base.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDurModal({
                  id: null,
                  name: '',
                  hours: '2.5',
                  shortDescription: '',
                  priceAdjustmentArs: '0',
                  active: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#324240]"
            >
              <Plus className="h-4 w-4 text-[#C9E6E0]" />
              Nueva Duración
            </button>
          </div>

          <div className="space-y-3">
            {(config?.durations || []).map((d) => (
              <div
                key={d.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
                  d.active ? 'border-[#E6DFD5] bg-[#FAF8F4]' : 'border-stone-200 bg-stone-100/70 opacity-75'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#1F2726]">{d.name}</span>
                    {d.shortDescription && (
                      <span className="text-xs text-[#546B66]">· {d.shortDescription}</span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        d.active
                          ? 'bg-[#E2F2EE] text-[#28534B]'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {d.active ? 'Activa' : 'Desactivada'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#395D56]">
                    Ajuste de precio:{' '}
                    {d.priceAdjustmentArs === 0
                      ? '+ $ 0 ARS (Incluida)'
                      : `+ ${formatARS(d.priceAdjustmentArs)} por persona`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleDurationActive(d)}
                    className="rounded-full border border-[#DFDDD6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4A5755] hover:bg-[#F2EEE7]"
                  >
                    {d.active ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDurModal({
                        id: d.id,
                        name: d.name,
                        hours: String(d.hours),
                        shortDescription: d.shortDescription,
                        priceAdjustmentArs: String(d.priceAdjustmentArs),
                        active: d.active,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#B7DCD4] bg-[#F1F9F7] px-3.5 py-1.5 text-xs font-semibold text-[#1F2726]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#395D56]" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDuration(d)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-3 py-1.5 text-xs font-semibold text-[#9A3E20]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PROPUESTAS CERÁMICAS */}
      {subTab === 'propuestas' && (
        <div className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
                Propuestas Cerámicas del Encuentro
              </h3>
              <p className="text-xs text-[#546B66]">
                Creá, editá, activá/desactivá o cambiá el orden en el que aparecen en el cotizador.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setExpModal({
                  id: null,
                  title: '',
                  description: '',
                  included: false,
                  extraPerPersonArs: '6000',
                  active: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#324240]"
            >
              <Plus className="h-4 w-4 text-[#C9E6E0]" />
              Nueva Propuesta Cerámica
            </button>
          </div>

          <div className="space-y-3">
            {(config?.experiences || []).map((ex, idx) => (
              <div
                key={ex.dbId}
                className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 ${
                  ex.active ? 'border-[#E6DFD5] bg-[#FAF8F4]' : 'border-stone-200 bg-stone-100/70 opacity-75'
                }`}
              >
                <div className="max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#546B66] border border-[#DFDDD6]">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold text-[#1F2726]">{ex.title}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        ex.included
                          ? 'bg-[#E2F2EE] text-[#28534B]'
                          : 'bg-[#F5EBD8] text-[#7D561E]'
                      }`}
                    >
                      {ex.included
                        ? 'Incluida ($0 extra)'
                        : `+ ${formatARS(ex.extraPerPersonArs)} / persona`}
                    </span>
                    {!ex.active && (
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                        Desactivada
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#546B66]">{ex.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveExperience(idx, -1)}
                    title="Subir orden"
                    className="rounded-full border border-[#DFDDD6] bg-white p-2 text-[#4A5755] hover:bg-[#E2F2EE] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === (config?.experiences.length || 1) - 1}
                    onClick={() => moveExperience(idx, 1)}
                    title="Bajar orden"
                    className="rounded-full border border-[#DFDDD6] bg-white p-2 text-[#4A5755] hover:bg-[#E2F2EE] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleExperienceActive(ex)}
                    className="rounded-full border border-[#DFDDD6] bg-white px-3 py-1.5 text-xs font-semibold text-[#4A5755]"
                  >
                    {ex.active ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setExpModal({
                        id: ex.dbId,
                        title: ex.title,
                        description: ex.description,
                        included: ex.included,
                        extraPerPersonArs: String(ex.rawPricePerPersonArs ?? ex.extraPerPersonArs),
                        active: ex.active,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#B7DCD4] bg-[#F1F9F7] px-3 py-1.5 text-xs font-semibold text-[#1F2726]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#395D56]" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteExperience(ex)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-3 py-1.5 text-xs font-semibold text-[#9A3E20]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: OPCIONALES Y DETALLES */}
      {subTab === 'opcionales' && (
        <div className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
                Experiencias y Detalles Opcionales
              </h3>
              <p className="text-xs text-[#546B66]">
                Configurá meriendas, barra de vinos, ambientación, fotografía o adicionales con
                precio por persona o precio fijo total.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setAddonModal({
                  id: null,
                  title: '',
                  description: '',
                  type: 'per_person',
                  priceArs: '10000',
                  active: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#324240]"
            >
              <Plus className="h-4 w-4 text-[#C9E6E0]" />
              Nuevo Opcional
            </button>
          </div>

          <div className="space-y-3">
            {(config?.addons || []).map((addon) => (
              <div
                key={addon.dbId}
                className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 ${
                  addon.active
                    ? 'border-[#E6DFD5] bg-[#FAF8F4]'
                    : 'border-stone-200 bg-stone-100/70 opacity-75'
                }`}
              >
                <div className="max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#1F2726]">{addon.title}</span>
                    <span className="rounded-full bg-[#E2F2EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#28534B]">
                      {formatARS(addon.priceArs)}{' '}
                      {addon.type === 'per_person' ? '/ por persona' : '· precio total fijo'}
                    </span>
                    {!addon.active && (
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                        Desactivado
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#546B66]">{addon.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAddonActive(addon)}
                    className="rounded-full border border-[#DFDDD6] bg-white px-3 py-1.5 text-xs font-semibold text-[#4A5755]"
                  >
                    {addon.active ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAddonModal({
                        id: addon.dbId,
                        title: addon.title,
                        description: addon.description,
                        type: addon.type,
                        priceArs: String(addon.priceArs),
                        active: addon.active,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#B7DCD4] bg-[#F1F9F7] px-3 py-1.5 text-xs font-semibold text-[#1F2726]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#395D56]" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAddon(addon)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-3 py-1.5 text-xs font-semibold text-[#9A3E20]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: DURATION */}
      {durModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveDuration}
            className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setDurModal(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
              {durModal.id ? 'Editar Duración' : 'Nueva Duración'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#546B66]">
                  Nombre visible (ej. &ldquo;2:30 hs&rdquo;) *
                </label>
                <input
                  required
                  value={durModal.name}
                  onChange={(e) => setDurModal({ ...durModal, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#546B66]">Horas numéricas</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    value={durModal.hours}
                    onChange={(e) => setDurModal({ ...durModal, hours: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#546B66]">
                    Ajuste ARS / persona
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={durModal.priceAdjustmentArs}
                    onChange={(e) =>
                      setDurModal({ ...durModal, priceAdjustmentArs: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Descripción corta</label>
                <input
                  value={durModal.shortDescription}
                  onChange={(e) => setDurModal({ ...durModal, shortDescription: e.target.value })}
                  placeholder="Ej. Experiencia Esencial"
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1F2726]">
                <input
                  type="checkbox"
                  checked={durModal.active}
                  onChange={(e) => setDurModal({ ...durModal, active: e.target.checked })}
                  className="h-4 w-4 accent-[#5B8C83]"
                />
                Activa y visible para clientes
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDurModal(null)}
                className="rounded-full border border-[#DFDDD6] px-4 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#C9E6E0]" />
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CERAMIC EXPERIENCE */}
      {expModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveExperience}
            className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setExpModal(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
              {expModal.id ? 'Editar Propuesta Cerámica' : 'Nueva Propuesta Cerámica'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Título *</label>
                <input
                  required
                  value={expModal.title}
                  onChange={(e) => setExpModal({ ...expModal, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Descripción</label>
                <textarea
                  rows={3}
                  value={expModal.description}
                  onChange={(e) => setExpModal({ ...expModal, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-3 space-y-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1F2726]">
                  <input
                    type="checkbox"
                    checked={expModal.included}
                    onChange={(e) => setExpModal({ ...expModal, included: e.target.checked })}
                    className="h-4 w-4 accent-[#5B8C83]"
                  />
                  Incluida en el precio base (sin costo extra)
                </label>
                {!expModal.included && (
                  <div>
                    <label className="text-xs font-semibold text-[#546B66]">
                      Costo extra por persona (ARS) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={expModal.extraPerPersonArs}
                      onChange={(e) =>
                        setExpModal({ ...expModal, extraPerPersonArs: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E6DFD5] bg-white px-3.5 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1F2726]">
                <input
                  type="checkbox"
                  checked={expModal.active}
                  onChange={(e) => setExpModal({ ...expModal, active: e.target.checked })}
                  className="h-4 w-4 accent-[#5B8C83]"
                />
                Activa y visible para clientes
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExpModal(null)}
                className="rounded-full border border-[#DFDDD6] px-4 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#C9E6E0]" />
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADDON */}
      {addonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveAddon}
            className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setAddonModal(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
              {addonModal.id ? 'Editar Opcional' : 'Nuevo Opcional / Detalle'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Título *</label>
                <input
                  required
                  value={addonModal.title}
                  onChange={(e) => setAddonModal({ ...addonModal, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Descripción</label>
                <textarea
                  rows={3}
                  value={addonModal.description}
                  onChange={(e) => setAddonModal({ ...addonModal, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#546B66]">Tipo de precio</label>
                  <select
                    value={addonModal.type}
                    onChange={(e) =>
                      setAddonModal({
                        ...addonModal,
                        type: e.target.value === 'flat' ? 'flat' : 'per_person',
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2.5 text-sm"
                  >
                    <option value="per_person">Por persona</option>
                    <option value="flat">Precio total fijo</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#546B66]">Precio (ARS) *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={addonModal.priceArs}
                    onChange={(e) => setAddonModal({ ...addonModal, priceArs: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1F2726]">
                <input
                  type="checkbox"
                  checked={addonModal.active}
                  onChange={(e) => setAddonModal({ ...addonModal, active: e.target.checked })}
                  className="h-4 w-4 accent-[#5B8C83]"
                />
                Activo y visible para clientes
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddonModal(null)}
                className="rounded-full border border-[#DFDDD6] px-4 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#C9E6E0]" />
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
