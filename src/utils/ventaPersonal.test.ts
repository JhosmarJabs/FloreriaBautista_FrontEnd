// npx tsx --test src/utils/ventaPersonal.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTOS_PRECIO_LIBRE, esPrecioLibre } from '../constants/precioLibre';
import {
  claveRenglon, direccionLegible, horaParaEnviar, leerCostoEnvio, leerPrecioLibre, limitarCantidad,
  recogeEnSucursal, renglonParaEnviar, sumarRenglones, validarEncargo, type DatosEncargo,
} from './ventaPersonal';

const RAMO = PRODUCTOS_PRECIO_LIBRE[0].id;
const CATALOGO = 'aaaaaaaa-1111-4222-8333-444444444444';

const encargo = (cambios: Partial<DatosEncargo> = {}): DatosEncargo => ({
  nombreCliente: 'Ana', telefono: '771 123-4567', notas: 'Ramo de tulipanes', productIds: [RAMO],
  fechaEntrega: '2026-12-25', horaEntrega: '16:30', puntoEntrega: 'DOMICILIO',
  calle: 'Juárez 1', colonia: 'Centro', municipio: 'Huejutla', referencias: 'Portón verde', ...cambios,
});
const faltan = (cambios: Partial<DatosEncargo>) => Object.keys(validarEncargo(encargo(cambios), '2026-12-25'));

test('los ids reservados son los del contrato del servidor', () => {
  assert.deepEqual(PRODUCTOS_PRECIO_LIBRE.map((p) => [p.id, p.nombre]), [
    ['f1b00000-0000-4000-8000-000000000001', 'Ramo'],
    ['f1b00000-0000-4000-8000-000000000002', 'Canasta'],
    ['f1b00000-0000-4000-8000-000000000003', 'Otro'],
  ]);
  assert.equal(esPrecioLibre(RAMO.toUpperCase()), true);
  assert.equal(esPrecioLibre(CATALOGO), false);
});

test('precio: acepta enteros, punto, coma decimal y coma de millares', () => {
  const casos: [string, number][] = [
    ['70', 70], ['45.50', 45.5], ['45,50', 45.5], ['45,5', 45.5], ['$ 100', 100],
    ['1,500', 1500], ['1,500.50', 1500.5], ['1', 1], ['20000', 20000], ['20,000', 20000],
  ];
  for (const [texto, valor] of casos) assert.equal(leerPrecioLibre(texto).valor, valor, texto);
});

test('precio: rechaza vacío, 0, negativo, fuera de rango, 3 decimales y letras', () => {
  for (const texto of ['', ' ', '0', '0.99', '-5', '20000.01', '45.123', 'abc', '4.5.6', '1e3', '.'])
    assert.ok(leerPrecioLibre(texto).error, `«${texto}» debía rechazarse`);
});

test('envío: vacío es 0 y admite de 0 a 20000', () => {
  assert.equal(leerCostoEnvio('').valor, 0);
  assert.equal(leerCostoEnvio('0').valor, 0);
  assert.equal(leerCostoEnvio('80,50').valor, 80.5);
  assert.ok(leerCostoEnvio('20000.01').error);
  assert.ok(leerCostoEnvio('-1').error);
});

test('total: Ramo $45 x2 y Ramo $100 suman 190; los decimales no se descuadran', () => {
  assert.equal(sumarRenglones([{ precio: 45, cantidad: 2 }, { precio: 100, cantidad: 1 }]), 190);
  assert.equal(sumarRenglones([{ precio: 0.1, cantidad: 3 }]), 0.3);
  assert.equal(sumarRenglones([{ precio: 1.1, cantidad: 3 }], 80.2), 83.5);
});

test('renglón: el precio libre separa por precio; el catálogo se agrupa por id', () => {
  assert.notEqual(claveRenglon(RAMO, 45), claveRenglon(RAMO, 100));
  assert.equal(claveRenglon(CATALOGO, 45), claveRenglon(CATALOGO, 100));
});

test('envío del renglón: precioLibre solo en los reservados', () => {
  assert.deepEqual(renglonParaEnviar(RAMO, 2, 45), { productId: RAMO, cantidad: 2, precioLibre: 45 });
  assert.deepEqual(renglonParaEnviar(CATALOGO, 2, 350), { productId: CATALOGO, cantidad: 2 });
});

test('cantidad entre el mínimo y 999', () => {
  assert.equal(limitarCantidad(1000, 1), 999);
  assert.equal(limitarCantidad(0, 1), 1);
  assert.equal(limitarCantidad(0, 0), 0);
});

test('encargo completo a domicilio y en sucursal: no falta nada', () => {
  assert.deepEqual(faltan({}), []);
  const sinDireccion = { calle: '', colonia: '', municipio: '', referencias: '' };
  assert.deepEqual(faltan({ puntoEntrega: 'SUCURSAL_AHUATITLA', ...sinDireccion }), []);
  assert.deepEqual(faltan({ puntoEntrega: 'SUCURSAL_HUIZI', ...sinDireccion }), []);
});

test('encargo: cada dato obligatorio que falta se señala', () => {
  assert.deepEqual(faltan({ nombreCliente: ' ' }), ['nombreCliente']);
  assert.deepEqual(faltan({ nombreCliente: ' cliente  MOSTRADOR ' }), ['nombreCliente']);
  for (const telefono of ['', '771123456', '77112345678', '+527711234567']) assert.deepEqual(faltan({ telefono }), ['telefono']);
  assert.deepEqual(faltan({ fechaEntrega: '' }), ['fechaEntrega']);
  assert.deepEqual(faltan({ fechaEntrega: '2026-12-24' }), ['fechaEntrega']);
  assert.deepEqual(faltan({ horaEntrega: '' }), ['horaEntrega']);
  assert.deepEqual(faltan({ puntoEntrega: '' }), ['puntoEntrega']);
  for (const campo of ['calle', 'colonia', 'municipio', 'referencias'] as const) assert.deepEqual(faltan({ [campo]: ' ' }), [campo]);
});

test('encargo: qué se va a vender solo es obligatorio con precio libre', () => {
  assert.deepEqual(faltan({ notas: '' }), ['notas']);
  assert.deepEqual(faltan({ notas: '', productIds: [CATALOGO] }), []);
});

test('hora en el formato del servidor', () => {
  assert.equal(horaParaEnviar('10:30'), '10:30:00');
  assert.equal(horaParaEnviar('10:30:00'), '10:30:00');
  assert.equal(horaParaEnviar(''), undefined);
});

test('un pedido de sucursal no se muestra como domicilio', () => {
  const sucursal = { calle: 'Recoge en sucursal Huizi', colonia: '', municipio: '', estado: 'Hidalgo' };
  const casa = { calle: 'Juárez 1', colonia: 'Centro', municipio: 'Huejutla', estado: 'Hidalgo', cp: '43000' };
  assert.equal(recogeEnSucursal(sucursal), true);
  assert.equal(recogeEnSucursal(casa), false);
  assert.equal(recogeEnSucursal(null), false);
  assert.equal(direccionLegible(sucursal, ['estado']), 'Recoge en sucursal Huizi');
  assert.equal(direccionLegible(casa), 'Juárez 1, Centro, Huejutla');
  assert.equal(direccionLegible(casa, ['estado', 'cp']), 'Juárez 1, Centro, Huejutla, Hidalgo, C.P. 43000');
});
