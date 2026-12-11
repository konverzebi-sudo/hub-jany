// Copy del post (Jefe de Contenido): botones "Generar copy para redes / para WhatsApp".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { armarPeticionCopy } = require('../api/sugerir-contenido.js');

test('copy para redes: usa la idea como base, pide voz natural y propone hashtags', () => {
  const p = armarPeticionCopy({ canal: 'redes', base: 'arrancó el torneo navideño', titulo: 'Torneo', marca: 'Nombre: Rancho' });
  assert.equal(p.canal, 'redes');
  assert.match(p.usuario, /arrancó el torneo navideño/);
  assert.match(p.usuario, /Nombre: Rancho/);
  assert.match(p.usuario, /5 a 8 hashtags/);
  assert.match(p.sistema, /robot o a IA/);
});

test('copy para WhatsApp: sin hashtags', () => {
  const p = armarPeticionCopy({ canal: 'whatsapp', base: 'idea' });
  assert.equal(p.canal, 'whatsapp');
  assert.match(p.usuario, /SIN hashtags/);
});

test('sin idea ni título no se llama a la IA', () => {
  assert.ok(armarPeticionCopy({ canal: 'redes', base: '  ' }).error);
});

test('la marca no va escrita en el código: el editor la lee del ADN en vivo', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'jefe-contenido-v2.html'), 'utf8');
  assert.match(html, /\['identidad','tono','redes'\]/);
  assert.match(html, /':brand-book\.'\+k/);
  assert.match(html, /modo:'copy'/);
});
