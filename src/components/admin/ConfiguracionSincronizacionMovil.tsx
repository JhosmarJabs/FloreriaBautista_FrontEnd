import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, RefreshCw, Save, Smartphone } from 'lucide-react';
import { AdminService } from '../../services/adminService';
import { useToast } from '../../hooks/useToast';
import type {
  ActualizarMobileSyncSettings,
  DatosMovilesSync,
  EstadoSyncEmpleado,
  MobileSyncSettings,
  ModoSyncMovil,
} from '../../types';

// Mismos rangos que valida el servidor (ActualizarMobileSyncSettingsRequest).
const LOTE_MIN = 1;
const LOTE_MAX = 50;
const REINTENTO_MIN = 1;
const REINTENTO_MAX = 60;

const INTERVALOS: { valor: number; etiqueta: string }[] = [
  { valor: 15, etiqueta: '15 minutos' },
  { valor: 30, etiqueta: '30 minutos' },
  { valor: 60, etiqueta: '1 hora' },
  { valor: 120, etiqueta: '2 horas' },
  { valor: 240, etiqueta: '4 horas' },
  { valor: 480, etiqueta: '8 horas' },
  { valor: 720, etiqueta: '12 horas' },
];

const MODOS: { id: ModoSyncMovil; titulo: string; ayuda: string }[] = [
  {
    id: 'TOTAL',
    titulo: 'Al momento (total)',
    ayuda: 'Cada venta y gasto se envía en cuanto hay señal. Datos al día; más uso del servidor.',
  },
  {
    id: 'PERIODICA',
    titulo: 'Cada cierto tiempo (periódica)',
    ayuda: 'Se envían juntos cada intervalo. Las ventas de mostrador aparecen en el panel con hasta ese retraso.',
  },
  {
    id: 'ADAPTATIVA',
    titulo: 'Adaptativa',
    ayuda: 'Al momento con Wi-Fi; con datos móviles, agrupadas por cantidad o tiempo.',
  },
];

type Formulario = ActualizarMobileSyncSettings;

const aFormulario = (s: MobileSyncSettings): Formulario => ({
  modo: s.modo,
  intervaloMinutos: s.intervaloMinutos,
  preferirWifi: s.preferirWifi,
  datosMoviles: s.datosMoviles,
  loteMinimo: s.loteMinimo,
  reintentoMaximoMinutos: s.reintentoMaximoMinutos,
});

const iguales = (a: Formulario, b: Formulario) =>
  a.modo === b.modo &&
  a.intervaloMinutos === b.intervaloMinutos &&
  a.preferirWifi === b.preferirWifi &&
  a.datosMoviles === b.datosMoviles &&
  a.loteMinimo === b.loteMinimo &&
  a.reintentoMaximoMinutos === b.reintentoMaximoMinutos;

const enRango = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

export const formatearDuracion = (minutos: number): string => {
  if (minutos < 1) return 'menos de 1 min';
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) {
    const resto = minutos % 60;
    return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
  }
  const dias = Math.floor(horas / 24);
  return `${dias} ${dias === 1 ? 'día' : 'días'}`;
};

const formatearFechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

const tarjeta =
  'bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden';
const cabeceraTarjeta =
  'px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-700 bg-gradient-to-r from-slate-50 to-white dark:from-slate-800 dark:to-slate-800';
const campo =
  'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40';

export default function ConfiguracionSincronizacionMovil() {
  const { showToast } = useToast();

  // ── Configuración ──────────────────────────────────────────────
  const [guardado, setGuardado] = useState<MobileSyncSettings | null>(null);
  const [form, setForm] = useState<Formulario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [avanzadas, setAvanzadas] = useState(false);

  // ── Estado por empleado ────────────────────────────────────────
  const [estado, setEstado] = useState<EstadoSyncEmpleado[] | null>(null);
  const [cargandoEstado, setCargandoEstado] = useState(true);
  const [errorEstado, setErrorEstado] = useState<string | null>(null);

  const cargarConfiguracion = useCallback(async () => {
    setCargando(true);
    setErrorCarga(null);
    try {
      const res = await AdminService.getMobileSyncSettings();
      setGuardado(res.data);
      setForm(aFormulario(res.data));
    } catch (e) {
      setErrorCarga(e instanceof Error ? e.message : 'No se pudo cargar la configuración.');
    } finally {
      setCargando(false);
    }
  }, []);

  const cargarEstado = useCallback(async () => {
    setCargandoEstado(true);
    setErrorEstado(null);
    try {
      const res = await AdminService.getMobileSyncEstado();
      setEstado(res.data);
    } catch (e) {
      setErrorEstado(e instanceof Error ? e.message : 'No se pudo cargar el estado de sincronización.');
    } finally {
      setCargandoEstado(false);
    }
  }, []);

  // Una sola carga al entrar; no hay peticiones periódicas (solo el botón «Actualizar»).
  useEffect(() => {
    void cargarConfiguracion();
    void cargarEstado();
  }, [cargarConfiguracion, cargarEstado]);

  // ── Validación y cambios ───────────────────────────────────────
  const errores = useMemo(() => {
    const e: { lote?: string; reintento?: string } = {};
    if (form) {
      if (!enRango(form.loteMinimo, LOTE_MIN, LOTE_MAX))
        e.lote = `Escribe un número entero entre ${LOTE_MIN} y ${LOTE_MAX}.`;
      if (!enRango(form.reintentoMaximoMinutos, REINTENTO_MIN, REINTENTO_MAX))
        e.reintento = `Escribe un número entero entre ${REINTENTO_MIN} y ${REINTENTO_MAX} minutos.`;
    }
    return e;
  }, [form]);

  const hayErrores = Boolean(errores.lote || errores.reintento);
  const hayCambios = Boolean(form && guardado && !iguales(form, aFormulario(guardado)));
  const puedeGuardar = hayCambios && !hayErrores && !guardando;

  const cambiar = <K extends keyof Formulario>(clave: K, valor: Formulario[K]) =>
    setForm(prev => (prev ? { ...prev, [clave]: valor } : prev));

  // Si el error está en opciones avanzadas, se despliegan para que se vea el mensaje del campo.
  const avanzadasVisibles = avanzadas || hayErrores;

  const guardar = async () => {
    if (!form || !puedeGuardar) return;
    setGuardando(true);
    try {
      const res = await AdminService.updateMobileSyncSettings(form);
      setGuardado(res.data);
      setForm(aFormulario(res.data));
      showToast('Configuración guardada. Cada celular la aplicará en su siguiente sincronización.', 'success');
    } catch (e) {
      const status = (e as { status?: number })?.status;
      const mensaje =
        status === 403
          ? 'No tienes permisos para cambiar la configuración de sincronización.'
          : e instanceof Error
            ? e.message
            : 'No se pudo guardar la configuración.';
      // El formulario conserva lo escrito (no se recarga).
      showToast(mensaje, 'error');
    } finally {
      setGuardando(false);
    }
  };

  // ── Tabla de estado ────────────────────────────────────────────
  // Umbral de atraso: más de 2 intervalos. En «al momento» no hay intervalo: se usa el mínimo (15 min).
  const umbralMinutos = useMemo(() => {
    const base = !guardado || guardado.modo === 'TOTAL' ? INTERVALOS[0].valor : guardado.intervaloMinutos;
    return base * 2;
  }, [guardado]);

  const filas = useMemo(() => {
    if (!estado) return [];
    // Nunca sincronizó primero; luego la más antigua (el servidor ya ordena así, se asegura aquí).
    return [...estado].sort((a, b) => {
      const ta = a.ultimaSincronizacionEn ? new Date(a.ultimaSincronizacionEn).getTime() : -Infinity;
      const tb = b.ultimaSincronizacionEn ? new Date(b.ultimaSincronizacionEn).getTime() : -Infinity;
      return ta === tb ? a.nombre.localeCompare(b.nombre) : ta - tb;
    });
  }, [estado]);

  const textoAtraso = (f: EstadoSyncEmpleado): string | null => {
    if (f.ultimaSincronizacionEn === null || f.minutosDesdeUltima === null) return 'Nunca ha sincronizado';
    if (f.minutosDesdeUltima > umbralMinutos) return `Sin enviar desde hace ${formatearDuracion(f.minutosDesdeUltima)}`;
    return null;
  };

  const opcionesIntervalo = useMemo(() => {
    if (!form) return INTERVALOS;
    return INTERVALOS.some(i => i.valor === form.intervaloMinutos)
      ? INTERVALOS
      : [...INTERVALOS, { valor: form.intervaloMinutos, etiqueta: `${form.intervaloMinutos} minutos` }].sort(
          (a, b) => a.valor - b.valor,
        );
  }, [form]);

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      {/* ── Formulario ── */}
      <div className={tarjeta}>
        <div className={cabeceraTarjeta}>
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">Sincronización de los celulares</h3>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            Define cómo envían los celulares de los empleados sus ventas y gastos al servidor.
          </p>
        </div>

        {cargando && (
          <div className="p-6 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400" role="status">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando configuración…
          </div>
        )}

        {!cargando && errorCarga && (
          <div className="p-4 sm:p-6" role="alert">
            <p className="text-sm text-red-600 dark:text-red-400 break-words">{errorCarga}</p>
            <button
              type="button"
              onClick={() => void cargarConfiguracion()}
              className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50"
            >
              <RefreshCw className="w-4 h-4" /> Reintentar
            </button>
          </div>
        )}

        {!cargando && !errorCarga && form && guardado && (
          <div className="p-4 sm:p-6 space-y-6">
            {/* Modo */}
            <fieldset className="space-y-2 min-w-0">
              <legend className="text-sm font-bold text-slate-800 dark:text-white mb-2">Modo de envío</legend>
              {MODOS.map(m => {
                const activo = form.modo === m.id;
                return (
                  <label
                    key={m.id}
                    className={`flex items-start gap-3 p-3 sm:p-4 rounded-xl border cursor-pointer transition-colors ${
                      activo
                        ? 'border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-900/30'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="modo-sync"
                      value={m.id}
                      checked={activo}
                      onChange={() => cambiar('modo', m.id)}
                      className="mt-1 shrink-0 accent-blue-600"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{m.titulo}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 break-words">{m.ayuda}</span>
                    </span>
                  </label>
                );
              })}
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                El corte de caja y los cambios de estado de un pedido se envían siempre al momento.
              </p>
            </fieldset>

            {/* Intervalo: periódica y adaptativa */}
            {form.modo !== 'TOTAL' && (
              <div className="space-y-1.5">
                <label htmlFor="sync-intervalo" className="block text-sm font-bold text-slate-800 dark:text-white">
                  Intervalo de envío
                </label>
                <select
                  id="sync-intervalo"
                  value={form.intervaloMinutos}
                  onChange={e => cambiar('intervaloMinutos', Number(e.target.value))}
                  className={`${campo} sm:max-w-xs`}
                >
                  {opcionesIntervalo.map(i => (
                    <option key={i.valor} value={i.valor}>
                      {i.etiqueta}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Preferir Wi-Fi: periódica */}
            {form.modo === 'PERIODICA' && (
              <div className="flex items-center justify-between gap-4 p-3 sm:p-4 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900">
                <div className="min-w-0">
                  <p id="sync-wifi-etiqueta" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Preferir Wi-Fi
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                    Con datos móviles, el celular espera un intervalo más antes de enviar.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    role="switch"
                    aria-labelledby="sync-wifi-etiqueta"
                    checked={form.preferirWifi}
                    onChange={e => cambiar('preferirWifi', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/50 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full peer-checked:after:border-white" />
                </label>
              </div>
            )}

            {/* Datos móviles: adaptativa */}
            {form.modo === 'ADAPTATIVA' && (
              <fieldset className="space-y-2 min-w-0">
                <legend className="text-sm font-bold text-slate-800 dark:text-white mb-2">Con datos móviles</legend>
                {([
                  { id: 'PERMITIDOS', titulo: 'Enviar todo', ayuda: 'Se envía todo agrupado, también con datos móviles.' },
                  { id: 'SOLO_PRIORITARIAS', titulo: 'Solo lo urgente', ayuda: 'Con datos móviles solo se envía lo urgente; el resto espera a tener Wi-Fi.' },
                ] as { id: DatosMovilesSync; titulo: string; ayuda: string }[]).map(o => (
                  <label
                    key={o.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      form.datosMoviles === o.id
                        ? 'border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-900/30'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="datos-moviles-sync"
                      value={o.id}
                      checked={form.datosMoviles === o.id}
                      onChange={() => cambiar('datosMoviles', o.id)}
                      className="mt-1 shrink-0 accent-blue-600"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{o.titulo}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 break-words">{o.ayuda}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}

            {/* Opciones avanzadas */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl">
              <button
                type="button"
                onClick={() => setAvanzadas(v => !v)}
                aria-expanded={avanzadasVisibles}
                aria-controls="sync-avanzadas"
                className="w-full flex items-center justify-between gap-3 px-3 sm:px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Opciones avanzadas
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${avanzadasVisibles ? 'rotate-180' : ''}`} />
              </button>
              {avanzadasVisibles && (
                <div id="sync-avanzadas" className="px-3 sm:px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <label htmlFor="sync-lote" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Enviar al juntar N registros
                    </label>
                    <input
                      id="sync-lote"
                      type="number"
                      inputMode="numeric"
                      min={LOTE_MIN}
                      max={LOTE_MAX}
                      step={1}
                      value={Number.isNaN(form.loteMinimo) ? '' : form.loteMinimo}
                      onChange={e => cambiar('loteMinimo', e.target.value === '' ? NaN : Number(e.target.value))}
                      aria-invalid={Boolean(errores.lote)}
                      aria-describedby={errores.lote ? 'sync-lote-error' : undefined}
                      className={campo}
                    />
                    {errores.lote && (
                      <p id="sync-lote-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                        {errores.lote}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <label htmlFor="sync-reintento" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Esperar como máximo entre reintentos (min)
                    </label>
                    <input
                      id="sync-reintento"
                      type="number"
                      inputMode="numeric"
                      min={REINTENTO_MIN}
                      max={REINTENTO_MAX}
                      step={1}
                      value={Number.isNaN(form.reintentoMaximoMinutos) ? '' : form.reintentoMaximoMinutos}
                      onChange={e =>
                        cambiar('reintentoMaximoMinutos', e.target.value === '' ? NaN : Number(e.target.value))
                      }
                      aria-invalid={Boolean(errores.reintento)}
                      aria-describedby={errores.reintento ? 'sync-reintento-error' : undefined}
                      className={campo}
                    />
                    {errores.reintento && (
                      <p id="sync-reintento-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                        {errores.reintento}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Guardar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {guardado.actualizadoEn
                  ? `Última modificación: ${formatearFechaHora(guardado.actualizadoEn)}`
                  : 'Sin modificaciones: se usan los valores iniciales.'}
              </p>
              <button
                type="button"
                onClick={() => void guardar()}
                disabled={!puedeGuardar}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Estado por empleado ── */}
      <div className={tarjeta}>
        <div className={`${cabeceraTarjeta} flex items-center justify-between gap-3`}>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">Estado por empleado</h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Cuándo envió cada celular por última vez y cuántos registros tiene pendientes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void cargarEstado()}
            disabled={cargandoEstado}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${cargandoEstado ? 'animate-spin' : ''}`} /> Actualizar
          </button>
        </div>

        {cargandoEstado && !estado && (
          <div className="p-6 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400" role="status">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando estado…
          </div>
        )}

        {errorEstado && (
          <div className="p-4 sm:p-6" role="alert">
            <p className="text-sm text-red-600 dark:text-red-400 break-words">{errorEstado}</p>
            <button
              type="button"
              onClick={() => void cargarEstado()}
              className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50"
            >
              <RefreshCw className="w-4 h-4" /> Reintentar
            </button>
          </div>
        )}

        {!errorEstado && estado && filas.length === 0 && (
          <p className="p-6 text-sm text-slate-500 dark:text-slate-400">Aún no hay empleados que hayan sincronizado.</p>
        )}

        {!errorEstado && filas.length > 0 && (
          <>
            {/* Escritorio: tabla */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-700">
                    <th className="px-3 lg:px-6 py-3 font-bold">Empleado</th>
                    <th className="px-3 lg:px-4 py-3 font-bold">Última sincronización</th>
                    <th className="px-3 lg:px-4 py-3 font-bold text-right">Pendientes</th>
                    <th className="px-3 lg:px-6 py-3 font-bold">Versión de la app</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {filas.map(f => {
                    const atraso = textoAtraso(f);
                    return (
                      <tr key={f.usuarioId} className={atraso ? 'bg-amber-50/60 dark:bg-amber-900/10' : ''}>
                        <td className="px-3 lg:px-6 py-3 font-semibold text-slate-800 dark:text-slate-200">{f.nombre}</td>
                        <td className="px-3 lg:px-4 py-3 text-slate-600 dark:text-slate-300">
                          {f.ultimaSincronizacionEn ? (
                            <>
                              {formatearFechaHora(f.ultimaSincronizacionEn)}
                              {f.minutosDesdeUltima !== null && (
                                <span className="text-slate-400 dark:text-slate-500"> · hace {formatearDuracion(f.minutosDesdeUltima)}</span>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                          {atraso && (
                            <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {atraso}
                            </span>
                          )}
                        </td>
                        <td className="px-3 lg:px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-200">{f.pendientesReportados}</td>
                        <td className="px-3 lg:px-6 py-3 text-slate-600 dark:text-slate-300">{f.versionApp ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pantallas angostas: tarjetas */}
            <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-700">
              {filas.map(f => {
                const atraso = textoAtraso(f);
                return (
                  <li key={f.usuarioId} className={`p-4 space-y-1.5 ${atraso ? 'bg-amber-50/60 dark:bg-amber-900/10' : ''}`}>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 break-words">{f.nombre}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                      Última sincronización:{' '}
                      {f.ultimaSincronizacionEn
                        ? `${formatearFechaHora(f.ultimaSincronizacionEn)}${
                            f.minutosDesdeUltima !== null ? ` · hace ${formatearDuracion(f.minutosDesdeUltima)}` : ''
                          }`
                        : '—'}
                    </p>
                    {atraso && (
                      <p className="flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {atraso}
                      </p>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Pendientes: <span className="font-semibold tabular-nums">{f.pendientesReportados}</span>
                      {' · '}Versión: {f.versionApp ?? '—'}
                    </p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
