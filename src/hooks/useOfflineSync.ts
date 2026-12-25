import { useState, useEffect, useCallback } from 'react';
import { isAxiosError } from 'axios';
import api from '../services/api';
import { useAuth } from './useAuth';
import { idDesdeJwt } from '../utils/auth';
import {
  obtenerPendientes,
  eliminarVenta,
  modificarVenta,
  obtenerVenta,
  COLA_OFFLINE_CAMBIO,
  type OfflineSale,
} from '../services/offlineSalesQueue';

const MAX_RETRIES = 5;
const RETRY_INTERVAL_MS = 30_000;

// Candado a nivel de módulo: una sola sincronización por pestaña aunque el hook se monte varias veces.
let sincronizando = false;

type ResultadoEnvio = 'ok' | 'reintentar' | 'sin-sesion';

async function enviarVenta(sale: OfflineSale): Promise<ResultadoEnvio> {
  try {
    // Cliente `api`: pone el accessToken y renueva la sesión en 401 con su interceptor.
    // Todo lo que está en esta cola llegó por un fallo de red y se envía marcado como tal.
    await api.post('/api/orders/physical', {
      ...sale.payload,
      idLocalOffline: sale.idLocalOffline,
      ventaSincronizadaSinConexion: true,
      // Instante real de la venta (ISO UTC): el servidor lo valida y lo usa como fecha contable.
      capturadoEn: sale.creadoEn,
    });
    return 'ok';
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    // Sin respuesta (red) o 5xx: se reintenta sin contar intento.
    if (status === undefined || status >= 500) return 'reintentar';
    // 401 aquí significa que el refresh también falló: las siguientes ventas fallarían igual.
    if (status === 401) return 'sin-sesion';
    if (status >= 400 && status !== 408 && status !== 429) {
      const data = isAxiosError(error) ? error.response?.data : undefined;
      // La validación automática del servidor no trae `message`, sino `errors` por campo.
      const mensaje = typeof data?.message === 'string' && data.message
        ? data.message
        : Object.values((data?.errors ?? {}) as Record<string, string[]>).flat()[0]
          ?? `El servidor la rechazó (${status}).`;
      await modificarVenta(sale.idLocalOffline, (v) => ({ ...v, intentos: v.intentos + 1, error: mensaje }));
    }
    return 'reintentar';
  }
}

export function useOfflineSync() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  // Rechazadas por el servidor: necesitan que alguien las corrija, no se están sincronizando.
  const [rechazadasCount, setRechazadasCount] = useState(0);
  // Dueño de la sesión activa (claim `sub`, el mismo que usa el servidor para atribuir la venta).
  const { token } = useAuth();
  const usuarioId = idDesdeJwt(token);

  const refreshCount = useCallback(async () => {
    try {
      const ventas = await obtenerPendientes(usuarioId);
      const rechazadas = ventas.filter((v) => v.error).length;
      setRechazadasCount(rechazadas);
      setPendingCount(ventas.length - rechazadas);
    } catch { /* IndexedDB unavailable */ }
  }, [usuarioId]);

  const syncAll = useCallback(async () => {
    // Sin sesión no se envía nada: cada venta solo sale con la sesión de quien la capturó.
    if (sincronizando || !navigator.onLine || !usuarioId) return;
    sincronizando = true;
    try {
      const pendientes = await obtenerPendientes(usuarioId);
      const ordenadas = pendientes.sort(
        (a, b) => new Date(a.creadoEn).getTime() - new Date(b.creadoEn).getTime(),
      );
      for (const sale of ordenadas) {
        // Se relee: pudo empezar a corregirse o enviarse desde que se armó la lista.
        const vigente = await obtenerVenta(sale.idLocalOffline);
        if (!vigente || vigente.enCorreccion || vigente.intentos >= MAX_RETRIES) continue;
        // La sesión pudo cambiar a mitad de la ronda (p. ej. cierre de sesión): se comprueba antes
        // de cada envío para no mandar la venta de A con el token de B.
        if (idDesdeJwt(localStorage.getItem('accessToken')) !== usuarioId) break;
        const resultado = await enviarVenta(vigente);
        if (resultado === 'ok') {
          await eliminarVenta(sale.idLocalOffline);
        } else if (resultado === 'sin-sesion' || !navigator.onLine) {
          break;
        }
      }
    } finally {
      sincronizando = false;
      await refreshCount();
    }
  }, [refreshCount, usuarioId]);

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); syncAll(); };
    const handleOffline = () => setIsOnline(false);

    const handleColaCambio = () => { refreshCount(); };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(COLA_OFFLINE_CAMBIO, handleColaCambio);
    refreshCount();

    const interval = setInterval(() => {
      if (navigator.onLine) syncAll();
    }, RETRY_INTERVAL_MS);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(COLA_OFFLINE_CAMBIO, handleColaCambio);
      clearInterval(interval);
    };
  }, [syncAll, refreshCount]);

  return { isOnline, pendingCount, rechazadasCount, syncAll, refreshCount };
}
