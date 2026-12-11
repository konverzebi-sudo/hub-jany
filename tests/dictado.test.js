// Dictado por voz gratis en las cajas de chat de los Jefes: texto que se arma y páginas que lo cargan.
// Sin navegador ni costos: el reconocimiento de voz es del propio navegador y aquí solo se prueba la lógica.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { unirTexto } = require('../js/dictado.js');

test('Dictado: une lo escrito con lo dictado con un solo espacio', () => {
  assert.equal(unirTexto('Quiero un post', 'sobre café'), 'Quiero un post sobre café');
  assert.equal(unirTexto('Quiero un post ', 'sobre café'), 'Quiero un post sobre café');
  assert.equal(unirTexto('', '  hola   mundo '), 'hola mundo');
});

test('Dictado: sin voz detectada deja el texto como estaba', () => {
  assert.equal(unirTexto('Texto previo', ''), 'Texto previo');
  assert.equal(unirTexto('Texto previo', '   '), 'Texto previo');
  assert.equal(unirTexto(null, undefined), '');
});

test('Dictado: no usa el servidor ni servicios de pago', () => {
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'js', 'dictado.js'), 'utf8');
  assert.match(codigo, /SpeechRecognition/);
  assert.doesNotMatch(codigo, /fetch\(|XMLHttpRequest|api\.openai|elevenlabs/i);
});

test('Dictado: todas las páginas con caja de chat cargan el dictado', () => {
  const raiz = path.join(__dirname, '..');
  const paginas = fs.readdirSync(raiz).filter((f) => f.endsWith('.html')).filter((f) => /hero-search/.test(fs.readFileSync(path.join(raiz, f), 'utf8')));
  assert.ok(paginas.length >= 7, 'se esperaban al menos 7 páginas con caja de chat, hay ' + paginas.length);
  const sin = paginas.filter((f) => !fs.readFileSync(path.join(raiz, f), 'utf8').includes('/js/dictado.js'));
  assert.deepEqual(sin, [], 'páginas con chat que no cargan el dictado: ' + sin.join(', '));
});
