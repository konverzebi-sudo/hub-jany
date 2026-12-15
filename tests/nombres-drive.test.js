// Nombres de los archivos de la nube: código de la marca y formato Ca_ / Cc_. Sin red.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../js/nombres-drive.js');

test('código de marca: una palabra toma sus 3 primeras letras', () => {
  assert.equal(N.codigoDeMarca('Jany'), 'JAN');
  assert.equal(N.codigoDeMarca('Óptica'), 'OPT');
});

test('código de marca: varias palabras toma la inicial de cada una', () => {
  assert.equal(N.codigoDeMarca('Rancho Seco Central'), 'RSC');
  assert.equal(N.codigoDeMarca('Rancho Seco Central Jefes Extra'), 'RSC');
});

test('código de marca: dos palabras completa con letras de la primera', () => {
  assert.equal(N.codigoDeMarca('Jany Dávila'), 'JDA');
});

test('código de marca: vacío si no hay nombre', () => {
  assert.equal(N.codigoDeMarca(''), '');
  assert.equal(N.codigoDeMarca(null), '');
});

test('código final: el escrito a mano gana, en mayúsculas y máximo 3 letras', () => {
  assert.equal(N.codigoFinal('abcd', 'Rancho Seco Central'), 'ABC');
  assert.equal(N.codigoFinal('  ', 'Rancho Seco Central'), 'RSC');
});

test('anuncio: Ca_<campaña>_<CÓDIGO>_<01>, numeración con dos dígitos', () => {
  assert.equal(N.nombreAnuncio({ campana: 'Capacitación 1 a 1', marca: 'Rancho Seco Central', numero: 1 }), 'Ca_Capacitación 1 a 1_RSC_01');
  assert.equal(N.nombreAnuncio({ campana: 'Día de las Madres', codigo: 'mad', marca: 'Jany', numero: 12 }), 'Ca_Día de las Madres_MAD_12');
});

test('anuncio: quita caracteres que Drive no acepta en el nombre', () => {
  assert.equal(N.nombreAnuncio({ campana: 'Oferta: 2x1/hoy?', marca: 'Jany', numero: 3 }), 'Ca_Oferta 2x1hoy_JAN_03');
});

test('contenido: Cc_<CÓDIGO>_<h|p>_<01>', () => {
  assert.equal(N.nombreContenido({ marca: 'Jany', formato: 'post', numero: 1 }), 'Cc_JAN_p_01');
  assert.equal(N.nombreContenido({ marca: 'Jany', formato: 'historia', numero: 27 }), 'Cc_JAN_h_27');
  assert.equal(N.nombreContenido({ marca: 'Jany', formato: 'h', numero: 2 }), 'Cc_JAN_h_02');
});
