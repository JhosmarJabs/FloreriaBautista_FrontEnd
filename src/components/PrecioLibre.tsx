import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus } from 'lucide-react';
import { CANTIDAD_MAXIMA, MONTOS_SUGERIDOS, PRODUCTOS_PRECIO_LIBRE, type ProductoPrecioLibre } from '../constants/precioLibre';
import { leerPrecioLibre } from '../utils/ventaPersonal';

interface Props {
  /** Texto del botón que agrega el renglón. */
  textoAgregar: string;
  onAgregar: (producto: ProductoPrecioLibre, precio: number, cantidad: number) => void;
}

/**
 * Botones Ramo / Canasta / Otro: quien cobra pone el precio. No dependen del catálogo, así que
 * funcionan aunque no haya cargado o no haya conexión.
 */
export default function PrecioLibre({ textoAgregar, onAgregar }: Props) {
  const [elegido, setElegido] = useState<ProductoPrecioLibre | null>(null);

  return (
    <div className="space-y-2">
      <h3 className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">Precio libre</h3>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {PRODUCTOS_PRECIO_LIBRE.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setElegido(p)}
            className="min-h-12 px-2 rounded-xl border border-[#1e3a5f]/25 dark:border-white/15 bg-white dark:bg-slate-800 text-sm font-black text-[#1e3a5f] dark:text-white hover:bg-[#1e3a5f] hover:text-white dark:hover:bg-slate-700 transition-colors shadow-sm"
          >
            {p.nombre}
          </button>
        ))}
      </div>
      {elegido && (
        <Captura
          producto={elegido}
          textoAgregar={textoAgregar}
          onCerrar={() => setElegido(null)}
          onAgregar={(precio, cantidad) => {
            onAgregar(elegido, precio, cantidad);
            setElegido(null);
          }}
        />
      )}
    </div>
  );
}

interface CapturaProps {
  producto: ProductoPrecioLibre;
  textoAgregar: string;
  onCerrar: () => void;
  onAgregar: (precio: number, cantidad: number) => void;
}

function Captura({ producto, textoAgregar, onCerrar, onAgregar }: CapturaProps) {
  const [texto, setTexto] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const dialogo = useRef<HTMLDivElement>(null);
  const precio = leerPrecioLibre(texto);
  const error = texto.trim() ? precio.error : undefined;

  // El foco va al diálogo y no al campo: abrir el teclado taparía los montos sugeridos.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    dialogo.current?.focus();
    return () => anterior?.focus();
  }, []);

  const agregar = () => {
    if (precio.valor !== undefined) onAgregar(precio.valor, cantidad);
  };

  const botonCantidad =
    'w-11 h-11 shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-40';

  return createPortal(
    <div
      onClick={onCerrar}
      className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4"
    >
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="precio-libre-titulo"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onCerrar(); }}
        className="w-full max-w-sm max-h-full overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 shadow-2xl p-5 space-y-4 outline-none"
      >
        <h2 id="precio-libre-titulo" className="text-xl font-serif font-bold text-[#1e3a5f] dark:text-white">{producto.nombre}</h2>

        <div className="grid grid-cols-5 gap-2">
          {MONTOS_SUGERIDOS.map((monto) => {
            const marcado = precio.valor === monto;
            return (
              <button
                key={monto}
                type="button"
                aria-pressed={marcado}
                onClick={() => setTexto(String(monto))}
                className={`h-11 rounded-xl border text-sm font-black transition-colors ${
                  marcado
                    ? 'bg-[#1e3a5f] border-[#1e3a5f] text-white dark:bg-[#eab308] dark:border-[#eab308] dark:text-[#1e3a5f]'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-600 text-[#1e3a5f] dark:text-slate-100 hover:border-[#1e3a5f] dark:hover:border-[#eab308]'
                }`}
              >
                ${monto}
              </button>
            );
          })}
        </div>

        <div>
          <label htmlFor="precio-libre-monto" className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Precio por pieza</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-slate-500 dark:text-slate-400">$</span>
            <input
              id="precio-libre-monto"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') agregar(); }}
              aria-invalid={!!error}
              aria-describedby="precio-libre-ayuda"
              className={`w-full h-12 pl-9 pr-4 rounded-xl border bg-slate-50 dark:bg-slate-900 text-lg font-black text-[#1e3a5f] dark:text-white outline-none focus:ring-2 ${
                error ? 'border-rose-500 focus:ring-rose-500/30' : 'border-slate-200 dark:border-slate-600 focus:ring-[#1e3a5f]/30 dark:focus:ring-[#eab308]/40'
              }`}
            />
          </div>
          <p id="precio-libre-ayuda" role={error ? 'alert' : undefined} className={`mt-1.5 text-xs font-medium ${error ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
            {error ?? 'De $1 a $20,000.'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Cantidad</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Quitar una pieza" disabled={cantidad <= 1} onClick={() => setCantidad((c) => c - 1)} className={botonCantidad}>
              <Minus className="w-4 h-4" />
            </button>
            <span aria-live="polite" className="w-10 text-center text-lg font-black text-[#1e3a5f] dark:text-white">{cantidad}</span>
            <button type="button" aria-label="Agregar una pieza" disabled={cantidad >= CANTIDAD_MAXIMA} onClick={() => setCantidad((c) => c + 1)} className={botonCantidad}>
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onCerrar} className="px-4 h-12 rounded-xl border border-slate-200 dark:border-slate-600 text-sm font-bold text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
            Cancelar
          </button>
          <button
            type="button"
            onClick={agregar}
            disabled={precio.valor === undefined}
            className="flex-1 h-12 px-3 rounded-xl bg-[#1e3a5f] dark:bg-blue-600 text-white text-sm font-black hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {textoAgregar}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
