import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { COLA_OFFLINE_CAMBIO, obtenerPendientes, type OfflineSale } from '../services/offlineSalesQueue';

interface Props {
  usuarioId: string | null;
  /** La que ya está abierta en el formulario: no se repite en la lista. */
  enEdicion?: string;
  onCorregir: (venta: OfflineSale) => void;
}

/** Ventas guardadas sin conexión que el servidor rechazó: se muestran con el motivo para corregirlas. */
export default function VentasPorCorregir({ usuarioId, enEdicion, onCorregir }: Props) {
  const [ventas, setVentas] = useState<OfflineSale[]>([]);

  useEffect(() => {
    let vigente = true;
    const cargar = () => {
      obtenerPendientes(usuarioId)
        .then((todas) => { if (vigente) setVentas(todas.filter((v) => v.error)); })
        .catch(() => { /* IndexedDB no disponible: tampoco hay cola */ });
    };
    cargar();
    window.addEventListener(COLA_OFFLINE_CAMBIO, cargar);
    return () => { vigente = false; window.removeEventListener(COLA_OFFLINE_CAMBIO, cargar); };
  }, [usuarioId]);

  const visibles = ventas.filter((v) => v.idLocalOffline !== enEdicion);
  if (visibles.length === 0) return null;

  return (
    <section
      aria-labelledby="ventas-por-corregir"
      className="mb-6 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-4 sm:p-5"
    >
      <h2 id="ventas-por-corregir" className="flex items-center gap-2 text-base font-black text-rose-700 dark:text-rose-300">
        <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
        Ventas sin enviar por corregir
      </h2>
      <ul className="mt-3 space-y-2">
        {visibles.map((v) => (
          <li key={v.idLocalOffline} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl bg-white dark:bg-slate-800 p-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-slate-800 dark:text-white break-words">{String(v.payload.nombreCliente ?? 'Sin nombre')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Capturada el {new Date(v.creadoEn).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
              <p className="mt-1 text-sm font-medium text-rose-700 dark:text-rose-300 break-words">{v.error}</p>
            </div>
            <button
              type="button"
              onClick={() => onCorregir(v)}
              className="h-11 px-5 shrink-0 rounded-xl bg-rose-600 text-white text-sm font-black hover:bg-rose-700 transition-colors"
            >
              Corregir
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
