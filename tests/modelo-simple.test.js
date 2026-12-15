// Tareas simples (api/sugerir-contenido.js): por defecto usan el mismo modelo de siempre; MODELO_SIMPLE lo cambia sin tocar código.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./helpers/simulador');

const USO = { input_tokens: 50, output_tokens: 20 };
const JSON_OK = '{"gancho":"g","caption":"c"}';

test('Sugerir contenido: sin MODELO_SIMPLE usa claude-sonnet-4-6', async () => {
  delete process.env.MODELO_SIMPLE;
  delete require.cache[require.resolve('../api/sugerir-contenido.js')];
  S.reiniciar({ respuesta: S.respuestaJSON(JSON_OK, USO) });
  const r = await S.llamar('api/sugerir-contenido.js', { idea: 'un café' });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(S.enviados[0].model, 'claude-sonnet-4-6');
});

test('Sugerir contenido: con MODELO_SIMPLE usa ese modelo', async () => {
  process.env.MODELO_SIMPLE = 'modelo-barato-prueba';
  delete require.cache[require.resolve('../api/sugerir-contenido.js')];
  S.reiniciar({ respuesta: S.respuestaJSON(JSON_OK, USO) });
  const r = await S.llamar('api/sugerir-contenido.js', { idea: 'un café' });
  delete process.env.MODELO_SIMPLE;
  delete require.cache[require.resolve('../api/sugerir-contenido.js')];
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(S.enviados[0].model, 'modelo-barato-prueba');
});
