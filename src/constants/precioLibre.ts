/**
 * Venta de precio libre y puntos de entrega del personal.
 *
 * Copia de `Backend/Models/ProductosPrecioLibre.cs`: el servidor valida con esos valores, así que
 * un cambio se hace en los dos. Los ids son fijos para que los botones funcionen sin el catálogo.
 */
export interface ProductoPrecioLibre {
  id: string;
  nombre: string;
}

export const PRODUCTOS_PRECIO_LIBRE: readonly ProductoPrecioLibre[] = [
  { id: 'f1b00000-0000-4000-8000-000000000001', nombre: 'Ramo' },
  { id: 'f1b00000-0000-4000-8000-000000000002', nombre: 'Canasta' },
  { id: 'f1b00000-0000-4000-8000-000000000003', nombre: 'Otro' },
];

export const PRECIO_LIBRE_MINIMO = 1;
export const PRECIO_LIBRE_MAXIMO = 20000;
export const MONTOS_SUGERIDOS = [45, 50, 100, 120, 140] as const;
export const CANTIDAD_MAXIMA = 999;

export const esPrecioLibre = (productId: string): boolean =>
  PRODUCTOS_PRECIO_LIBRE.some((p) => p.id === productId.toLowerCase());

export type PuntoEntrega = 'SUCURSAL_AHUATITLA' | 'SUCURSAL_HUIZI' | 'DOMICILIO';

export const PUNTOS_ENTREGA: readonly { valor: PuntoEntrega; etiqueta: string }[] = [
  { valor: 'SUCURSAL_AHUATITLA', etiqueta: 'Recoge en sucursal Ahuatitla' },
  { valor: 'SUCURSAL_HUIZI', etiqueta: 'Recoge en sucursal Huizi' },
  { valor: 'DOMICILIO', etiqueta: 'Entrega a domicilio' },
];

/** Los encargos del personal no piden estado: el servidor guarda siempre este. */
export const ESTADO_ENTREGA = 'Hidalgo';
export const COSTO_ENVIO_MAXIMO = 20000;
