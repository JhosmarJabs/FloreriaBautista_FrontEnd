import React, { useState, useMemo, useRef } from 'react';
import {
  Search,
  Package,
  Plus,
  Minus,
  Save,
  AlertCircle,
  RefreshCw,
  History,
  ArrowUpRight,
  Filter,
  ChevronRight,
  Loader2,
  LayoutGrid,
  List,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AdminService } from '../../services/adminService';
import { InventoryItem, TipoInsumo } from '../../types';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../hooks/useAuth';
import { useDatasetEnMemoria } from '../../hooks/useDatasetEnMemoria';
import { coincideTexto } from '../../utils/textSearch';
import { estaBajoMinimo } from '../../services/listasAdmin';

export default function QuickInventoryPage() {
  // Último stock confirmado por el servidor de cada insumo que se está ajustando (FIX-012).
  const stockConfirmado = useRef<Record<string, number>>({});
  // Una fila que llega por delta sustituye el valor mostrado y el confirmado, y descarta el ajuste sin guardar de esa fila.
  const datasetConfig = useMemo(() => ({
    cargarTodo: AdminService.getInventoryIndex,
    cargarDelta: async (desde: string) => {
      const res = await AdminService.getInventoryDelta(desde);
      res.items.forEach(i => { delete stockConfirmado.current[i.id]; });
      return res;
    },
    getId: (i: InventoryItem) => i.id,
    estaActivo: (i: InventoryItem) => i.activo !== false,
  }), []);
  const { datos: items, cargando: loading, sincronizando, sincronizarDelta, aplicarParche } = useDatasetEnMemoria<InventoryItem>(datasetConfig);
  const [saving, setSaving] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [tipoFilter, setTipoFilter] = useState<'TODOS' | TipoInsumo>('TODOS');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const { showToast } = useToast();
  // Ajustar el stock es una escritura de inventario: el servidor la reserva al ADMIN (decisión 2026-10-25).
  const { esAdmin } = useAuth();

  const filteredItems = useMemo(() => items.filter(p => {
    const matchesSearch = coincideTexto(p.nombre, searchTerm) || coincideTexto(p.id, searchTerm);
    const matchesTipo = tipoFilter === 'TODOS' || p.tipo === tipoFilter;
    return matchesSearch && matchesTipo;
  }), [items, searchTerm, tipoFilter]);

  const handleAdjust = (id: string, delta: number) => {
    if (!esAdmin) return;
    const item = items.find(p => p.id === id);
    if (!item) return;
    if (!(id in stockConfirmado.current)) stockConfirmado.current[id] = item.stockActual;
    aplicarParche({ ...item, stockActual: Math.max(0, item.stockActual + delta) });
  };

  const handleSave = async (id: string) => {
    if (!esAdmin) return;
    const item = items.find(p => p.id === id);
    if (!item) return;

    setSaving(id);
    try {
      const respuesta = await AdminService.updateInventoryItem(id, {
        nombre: item.nombre,
        stockActual: item.stockActual,
        stockMinimo: item.stockMinimo,
        unidadMedida: item.unidadMedida,
        precioCosto: item.precioCosto,
        esFlorPrimaria: item.esFlorPrimaria,
        imagenUrl: item.imagenUrl
      });
      delete stockConfirmado.current[id];
      const guardado = (respuesta as any)?.data?.stockActual;
      if (typeof guardado === 'number' && guardado !== item.stockActual) {
        aplicarParche({ ...item, stockActual: guardado });
      }
      showToast('Stock guardado en servidor', 'success');
    } catch (error) {
      // El servidor no aceptó el valor: la tarjeta vuelve al último stock confirmado.
      if (id in stockConfirmado.current) {
        aplicarParche({ ...item, stockActual: stockConfirmado.current[id] });
        delete stockConfirmado.current[id];
      }
      const sinPermiso = error instanceof Error && error.message.startsWith('Error 403');
      showToast(
        sinPermiso ? 'No tienes permiso para guardar el stock' : 'Error al persistir cambios en la API',
        'error',
      );
    } finally {
      setSaving(null);
    }
  };

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-slate-100 dark:border-white/5 border-t-[#1e3a5f] rounded-full animate-spin"></div>
          <Package className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[#1e3a5f] w-6 h-6" />
        </div>
        <p className="text-slate-500 dark:text-slate-400 font-serif italic animate-pulse">Sincronizando inventario central...</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full space-y-6 max-w-[1500px] mx-auto p-0 md:p-2">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 relative z-10">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1e3a5f] dark:text-white tracking-tight">
            Archivo de <span className="text-[#eab308] italic">Insumos</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1 max-w-md font-medium italic text-xs leading-none">
            "Precisión botánica: Cada tallo cuenta en nuestra historia."
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => sincronizarDelta()}
            disabled={loading || sincronizando}
            className="flex items-center gap-3 px-6 py-4 bg-white dark:bg-slate-800 border border-slate-100 dark:border-white/5 text-[#1e3a5f] dark:text-slate-300 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-50 transition-all shadow-sm disabled:opacity-50"
          >
            <RefreshCw size={18} className={loading || sincronizando ? 'animate-spin' : ''} />
            Sincronizar
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { label: 'Referencias', value: items.length, trend: 'Bitácora total', icon: <Package />, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-500/10', border: 'border-blue-100 dark:border-blue-500/20' },
          { label: 'Bajo Mínimo', value: items.filter(estaBajoMinimo).length, trend: 'Prioridad compra', icon: <AlertCircle />, color: 'text-rose-600', bg: 'bg-rose-50 dark:bg-rose-500/10', border: 'border-rose-100 dark:border-rose-500/20' },
          { label: 'Costo Prom.', value: items.length > 0 ? `$${(items.reduce((acc, curr) => acc + curr.precioCosto, 0) / items.length).toFixed(1)}` : '$0', trend: 'Valor unitario', icon: <ArrowUpRight />, color: 'text-[#1e3a5f]', bg: 'bg-slate-100 dark:bg-slate-800/50', border: 'border-slate-200 dark:border-white/5' },
        ].map((s, i) => (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            key={i}
            className={`relative overflow-hidden rounded-xl border ${s.border} ${s.bg} p-4 transition-all group hover:shadow-lg last:col-span-2 lg:last:col-span-1`}
          >
            <div className="relative z-10 flex flex-col justify-between h-full">
              <p className="text-[9px] font-black text-slate-500 dark:text-slate-500 uppercase tracking-[0.2em]">{s.label}</p>
              <div className="mt-1 text-xl font-serif font-bold text-[#1e3a5f] dark:text-white leading-none">{s.value}</div>
              <p className={`text-[9px] mt-2 font-black uppercase tracking-[0.2em] ${s.color} opacity-80 flex items-center gap-1.5`}>
                <div className="w-1 h-1 rounded-full bg-current animate-pulse" />
                {s.trend}
              </p>
            </div>
            {React.cloneElement(s.icon as React.ReactElement, {
              className: `absolute -bottom-4 -right-4 w-24 h-24 ${s.color} opacity-[0.05] group-hover:scale-110 transition-transform`,
              strokeWidth: 2
            })}
          </motion.div>
        ))}
      </div>

      {/* Filters & Controls Bar */}
      <section className="bg-white/80 dark:bg-slate-800/40 backdrop-blur-md p-4 rounded-[2rem] shadow-sm border border-slate-100 dark:border-white/5 flex flex-col lg:flex-row gap-4 items-center transition-colors">
        <div className="relative flex-1 group w-full">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#1e3a5f] transition-colors" size={20} />
          <input 
            type="text" 
            placeholder="Buscar por nombre o ID de insumo..." 
            className="w-full pl-14 pr-4 py-4 bg-slate-50 dark:bg-slate-900 border-none rounded-2xl focus:ring-2 focus:ring-[#1e3a5f]/10 focus:bg-white dark:focus:bg-slate-950 transition-all text-sm font-medium text-[#1e3a5f] dark:text-white"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="flex items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 min-w-0 lg:w-56">
            <Filter className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <select 
              className="w-full pl-12 pr-12 py-4 bg-slate-50 dark:bg-slate-900 border-none rounded-2xl focus:ring-2 focus:ring-[#1e3a5f]/10 text-[10px] font-black uppercase tracking-widest text-[#1e3a5f] dark:text-slate-300 appearance-none cursor-pointer transition-colors shadow-inner"
              value={tipoFilter}
              onChange={(e) => setTipoFilter(e.target.value as 'TODOS' | TipoInsumo)}
            >
              <option value="TODOS">Todos</option>
              <option value="FLOR">Flores</option>
              <option value="INSUMO">Insumos</option>
            </select>
            <ChevronRight className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 rotate-90" size={16} />
          </div>

          <div className="flex bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl transition-colors">
            <button 
              onClick={() => setViewMode('grid')}
              className={`p-2.5 rounded-xl transition-all ${viewMode === 'grid' ? 'bg-white text-[#1e3a5f] shadow-md' : 'text-slate-400 hover:text-[#1e3a5f]'}`}
            >
              <LayoutGrid size={20} />
            </button>
            <button 
              onClick={() => setViewMode('list')}
              className={`p-2.5 rounded-xl transition-all ${viewMode === 'list' ? 'bg-white text-[#1e3a5f] shadow-md' : 'text-slate-400 hover:text-[#1e3a5f]'}`}
            >
              <List size={20} />
            </button>
          </div>
        </div>
      </section>

      {/* Inventory Grid/List */}
      <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" : "space-y-3"}>
        <AnimatePresence mode="popLayout">
          {filteredItems.map((item, index) => {
            const bajoMinimo = estaBajoMinimo(item);
            // En cuadrícula va sobre la foto; en lista, junto al tipo (la foto de 80 px la recortaba).
            const etiqueta = (
              <span className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-[0.2em] shadow-lg border border-white/20 ${bajoMinimo ? 'bg-rose-500 text-white animate-pulse' : 'bg-[#eab308] text-[#1e3a5f]'}`}>
                {bajoMinimo ? 'Requerido' : 'Óptimo'}
              </span>
            );
            const tipo = <span className="text-[9px] font-black text-[#eab308] dark:text-blue-400 uppercase tracking-[0.3em] mb-1 inline-block">{item.tipo}</span>;
            return (
            <motion.div 
              layout
              key={item.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ delay: index * 0.05 }}
              className={`bg-white/95 dark:bg-slate-800/40 backdrop-blur-xl min-w-0 rounded-[1.5rem] p-4 border border-slate-100 dark:border-white/5 hover:border-blue-500/20 hover:shadow-xl transition-all group flex relative overflow-hidden ${viewMode === 'list' ? 'flex-row items-center gap-6' : 'flex-col gap-4'}`}
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full -mr-12 -mt-12 group-hover:scale-110 transition-transform duration-1000" />
              
              {/* Product Image */}
              <div className={`${viewMode === 'list' ? 'w-20 h-20' : 'w-full aspect-square'} rounded-2xl bg-slate-100 dark:bg-slate-900 overflow-hidden relative flex-shrink-0 shadow-inner`}>
                {item.imagenUrl ? (
                  <img 
                    src={item.imagenUrl} 
                    alt={item.nombre} 
                    className="w-full h-full object-cover group-hover:scale-125 transition-transform duration-1000"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-slate-900 text-slate-300">
                    <Package size={48} strokeWidth={1} />
                  </div>
                )}
                {viewMode === 'grid' && <div className="absolute top-3 left-3">{etiqueta}</div>}
              </div>

              {/* Product Info */}
              <div className="flex-1 min-w-0 space-y-4 relative z-10">
                <div className="flex justify-between items-start">
                  <div className="space-y-1 min-w-0 break-words">
                    {viewMode === 'list' ? <div className="flex flex-wrap items-center gap-2">{tipo}{etiqueta}</div> : tipo}
                    <h3 className="text-xl font-serif font-bold text-[#1e3a5f] dark:text-white leading-tight group-hover:text-blue-600 transition-colors uppercase">{item.nombre}</h3>
                    <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">ID: {item.id.slice(0, 10).toUpperCase()}</p>
                  </div>
                </div>

                {/* Stock Controls */}
                <div className="bg-slate-50/50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-3 group-hover:bg-white transition-all shadow-inner">
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none">Disponible</span>
                    <div className="flex items-baseline gap-1">
                      <span className={`text-xl font-serif font-bold tracking-tight ${bajoMinimo ? 'text-rose-600' : 'text-[#1e3a5f] dark:text-white'}`}>
                        {item.stockActual}
                      </span>
                      <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase">{item.unidadMedida}</span>
                    </div>
                  </div>
                  
                  {esAdmin && (
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => handleAdjust(item.id, -1)}
                      className="w-10 h-10 flex items-center justify-center bg-white dark:bg-slate-800 border border-slate-100 dark:border-white/5 text-slate-600 rounded-xl hover:bg-rose-50 hover:text-rose-600 active:scale-90 transition-all shadow-sm"
                    >
                      <Minus size={18} />
                    </button>
                    <button 
                      onClick={() => handleAdjust(item.id, 1)}
                      className="w-10 h-10 flex items-center justify-center bg-white dark:bg-slate-800 border border-slate-100 dark:border-white/5 text-slate-600 rounded-xl hover:bg-blue-50 hover:text-[#1e3a5f] active:scale-90 transition-all shadow-sm"
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2">
                  <button className="flex-1 h-10 bg-white dark:bg-slate-800 text-[#1e3a5f] dark:text-slate-400 rounded-xl font-black text-[9px] uppercase tracking-widest border border-slate-100 dark:border-white/5 hover:bg-slate-50 transition-all flex items-center justify-center gap-2 shadow-sm">
                    <History size={14} className="text-[#eab308]" />
                    Bitácora
                  </button>
                  {esAdmin && (
                  <button 
                    onClick={() => handleSave(item.id)}
                    disabled={saving === item.id}
                    className={`flex-1 h-10 rounded-xl font-black text-[9px] uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 shadow-xl active:scale-95 ${saving === item.id ? 'bg-slate-100' : 'bg-[#1e3a5f] text-white hover:bg-[#eab308] hover:text-[#1e3a5f] shadow-blue-900/10'}`}
                  >
                    {saving === item.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Save size={14} />
                    )}
                    {saving === item.id ? 'SINC...' : 'REGISTRAR'}
                  </button>
                  )}
                </div>
              </div>
            </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Empty State */}
      {filteredItems.length === 0 && (
        <div className="py-24 flex flex-col items-center justify-center text-center space-y-8 bg-white/50 dark:bg-slate-800/30 backdrop-blur-md border-2 border-dashed border-slate-100 dark:border-white/5 rounded-[4rem] transition-colors">
          <div className="w-28 h-28 bg-white dark:bg-slate-900 rounded-[2.5rem] flex items-center justify-center shadow-2xl relative">
            <Package size={48} strokeWidth={1} className="text-[#1e3a5f]/20" />
            <motion.div 
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 20, ease: "linear" }}
              className="absolute inset-0 border-2 border-dashed border-[#eab308]/30 rounded-full"
            />
          </div>
          <div className="space-y-3">
            <h2 className="text-3xl font-serif font-bold text-[#1e3a5f] dark:text-white">Insumo Inexistente</h2>
            <p className="text-slate-500 dark:text-slate-400 max-w-xs mx-auto font-medium italic">"No hay registros que coincidan con los criterios de búsqueda."</p>
          </div>
          <button 
            onClick={() => { setSearchTerm(''); setTipoFilter('TODOS'); }}
            className="px-10 py-4 bg-[#1e3a5f] text-white rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-[#eab308] hover:text-[#1e3a5f] transition-all shadow-2xl shadow-blue-900/20"
          >
            Restaurar Almacén
          </button>
        </div>
      )}

      {/* Corporate Footer */}
      <footer className="flex flex-col md:flex-row items-center justify-between pt-10 border-t border-slate-100 dark:border-white/5 text-slate-400 text-[10px] font-black uppercase tracking-[0.4em] gap-6 transition-colors">
        <div className="flex items-center gap-10">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 bg-blue-500 rounded-full shadow-lg shadow-blue-500/50"></div>
            <span>Servidor Sincronizado</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 bg-[#eab308] rounded-full shadow-lg shadow-amber-500/50"></div>
            <span>{filteredItems.length} SKUs Disponibles</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
            <span>© 2024 FB</span>
            <div className="w-1.5 h-1.5 bg-slate-200 rounded-full" />
            <span className="text-[#1e3a5f] dark:text-blue-400/40">Logística de Almacén</span>
        </div>
      </footer>
    </div>
  );
}
