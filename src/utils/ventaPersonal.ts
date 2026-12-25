/** Reglas de la venta que registra el personal (mostrador y encargos). El servidor las repite. */
import {
  CANTIDAD_MAXIMA,
  COSTO_ENVIO_MAXIMO,
  PRECIO_LIBRE_MAXIMO,
  PRECIO_LIBRE_MINIMO,
  esPrecioLibre,
  type PuntoEntrega,
} from '../constants/precioLibre';

export type Monto = { valor: number; error?: undefined } | { valor?: undefined; error: string };

const enPesos = (n: number) => `$${n.toLocaleString('es-MX')}`;

/**
 * Lee un monto escrito a mano. Acepta «$», espacios, coma decimal («45,50») y coma de millares
 * («1,500»): una coma seguida de tres cifras es de millares.
 */
export function leerMonto(texto: string, minimo: number, maximo: number): Monto {
  let limpio = texto.replace(/[$\s]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(limpio)) limpio = limpio.replace(/,/g, '');
  else limpio = limpio.replace(',', '.');

  if (!/^(\d+\.?\d*|\.\d+)$/.test(limpio)) return { error: 'Escribe solo números, por ejemplo 45.50.' };
  if (/\.\d{3,}$/.test(limpio)) return { error: 'Usa máximo 2 decimales.' };
  const valor = Number(limpio);
  if (valor < minimo || valor > maximo) return { error: `Debe estar entre ${enPesos(minimo)} y ${enPesos(maximo)}.` };
  return { valor };
}

export const leerPrecioLibre = (texto: string): Monto =>
  leerMonto(texto, PRECIO_LIBRE_MINIMO, PRECIO_LIBRE_MAXIMO);

/** Vacío = sin costo de envío. */
export const leerCostoEnvio = (texto: string): Monto =>
  texto.trim() === '' ? { valor: 0 } : leerMonto(texto, 0, COSTO_ENVIO_MAXIMO);

/** Suma en centavos: con precios libres los decimales de punto flotante descuadran el total. */
export function sumarRenglones(renglones: { precio: number; cantidad: number }[], envio = 0): number {
  const centavos = renglones.reduce((a, r) => a + Math.round(r.precio * 100) * r.cantidad, 0);
  return (centavos + Math.round(envio * 100)) / 100;
}

/** «Ramo $45» y «Ramo $100» son dos renglones; un producto de catálogo sigue siendo uno por id. */
export const claveRenglon = (productId: string, precio: number): string =>
  esPrecioLibre(productId) ? `${productId}|${precio}` : productId;

export const limitarCantidad = (cantidad: number, minimo: number): number =>
  Math.min(CANTIDAD_MAXIMA, Math.max(minimo, cantidad));

/** El precio solo viaja en los productos reservados; en los demás el servidor lo rechaza. */
export const renglonParaEnviar = (productId: string, cantidad: number, precio: number) =>
  esPrecioLibre(productId)
    ? { productId, cantidad, precioLibre: precio }
    : { productId, cantidad };

export const normalizarTelefono = (telefono: string): string => telefono.replace(/[\s-]/g, '');

export interface DatosEncargo {
  nombreCliente: string;
  telefono: string;
  notas: string;
  productIds: string[];
  fechaEntrega: string;
  horaEntrega: string;
  puntoEntrega: PuntoEntrega | '';
  calle: string;
  colonia: string;
  municipio: string;
  referencias: string;
}

export type CampoEncargo = Exclude<keyof DatosEncargo, 'productIds'>;

/** Lo que le falta a un encargo, por campo. Vacío = se puede guardar. */
export function validarEncargo(d: DatosEncargo, hoy: string): Partial<Record<CampoEncargo, string>> {
  const errores: Partial<Record<CampoEncargo, string>> = {};
  const nombre = d.nombreCliente.trim().replace(/\s+/g, ' ');
  if (!nombre || nombre.toLowerCase() === 'cliente mostrador') errores.nombreCliente = 'Escribe el nombre del cliente.';
  if (!/^\d{10}$/.test(normalizarTelefono(d.telefono))) errores.telefono = 'Escribe el teléfono del cliente a 10 dígitos.';
  if (!d.notas.trim() && d.productIds.some(esPrecioLibre)) errores.notas = 'Escribe qué se va a vender.';
  if (!d.fechaEntrega) errores.fechaEntrega = 'Elige la fecha de entrega.';
  else if (d.fechaEntrega < hoy) errores.fechaEntrega = 'La fecha de entrega no puede ser anterior a hoy.';
  if (!d.horaEntrega) errores.horaEntrega = 'Elige la hora de entrega.';
  if (!d.puntoEntrega) errores.puntoEntrega = 'Elige la dirección: una sucursal o entrega a domicilio.';
  if (d.puntoEntrega === 'DOMICILIO') {
    if (!d.calle.trim()) errores.calle = 'Escribe la calle de entrega.';
    if (!d.colonia.trim()) errores.colonia = 'Escribe la colonia de entrega.';
    if (!d.municipio.trim()) errores.municipio = 'Escribe el municipio de entrega.';
    if (!d.referencias.trim()) errores.referencias = 'Escribe las referencias de la entrega.';
  }
  return errores;
}

/** `<input type="time">` da `10:30`; el servidor solo acepta `HH:mm:ss`. */
export const horaParaEnviar = (hora: string): string | undefined =>
  !hora ? undefined : hora.length === 5 ? `${hora}:00` : hora;

interface Direccion {
  calle: string;
  colonia?: string | null;
  municipio?: string | null;
  estado?: string | null;
  cp?: string | null;
}

/**
 * El pedido no trae `puntoEntrega`: el de sucursal se reconoce por el texto que el servidor
 * guarda como calle.
 */
export const recogeEnSucursal = (direccion?: Direccion | null): boolean =>
  !!direccion && direccion.calle.startsWith('Recoge en sucursal');

/** La dirección en una línea; la de sucursal es solo su texto, sin colonia ni estado. */
export function direccionLegible(d: Direccion, partes: ('estado' | 'cp')[] = []): string {
  if (recogeEnSucursal(d)) return d.calle;
  return [
    d.calle, d.colonia, d.municipio,
    partes.includes('estado') && d.estado,
    partes.includes('cp') && d.cp && `C.P. ${d.cp}`,
  ].filter(Boolean).join(', ');
}
