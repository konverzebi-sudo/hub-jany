/* Logotipo o @ dentro de la imagen: un solo bloque para todos los lugares donde se crea una imagen
 * (Jefe Productor IA, creador de contenido del Jefe de Contenido y del Jefe de Anuncios).
 * - Los logos salen de «brand-book.visual» del ADN (visual.logos = [{id,nombre,dataUrl}]; visual.logo = el principal).
 * - La elección se guarda por hub en el navegador («<hub>:marca-logo-pref»): se elige una vez y aplica a todo.
 * - MarcaLogo.montar(contenedor, clienteId)  -> pinta el bloque con sus casillas.
 * - MarcaLogo.payload(clienteId)            -> { modo: 'ninguno' | 'logo' | 'arroba', posicion, logoId?, texto? }
 *   Se manda como `marca` en la petición de imagen (api/consultor-financiero.js).
 */
(function () {
  'use strict';

  var DEF = { on: true, modo: 'logo', pos: 'abajo', logoId: '', arroba: '' };
  var cache = {};
  var uid = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clave(c) { return c + ':marca-logo-pref'; }

  function leerPref(c) {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(clave(c)) || 'null'); } catch (e) { p = null; }
    var out = Object.assign({}, DEF, p || {});
    if (!out.arroba) { // migra el @ que guardaba el Productor antes de este bloque
      try { out.arroba = localStorage.getItem(c + ':px-arroba') || ''; } catch (e) {}
    }
    return out;
  }
  function guardarPref(c, p) {
    try { localStorage.setItem(clave(c), JSON.stringify(p)); } catch (e) {}
  }

  function logosDe(visual) {
    var lista = visual && Array.isArray(visual.logos)
      ? visual.logos.filter(function (l) { return l && /^data:image\//.test(l.dataUrl || ''); })
      : [];
    if (!lista.length && visual && /^data:image\//.test(visual.logo || '')) {
      lista = [{ id: 'principal', nombre: 'Principal', dataUrl: visual.logo }];
    }
    return lista;
  }
  function cargarLogos(c) {
    if (cache[c]) return Promise.resolve(cache[c]);
    return Promise.resolve()
      .then(function () { return window.storage.get(c + ':brand-book.visual'); })
      .then(function (r) {
        var v = r && r.value ? JSON.parse(r.value) : null;
        cache[c] = logosDe(v);
        return cache[c];
      })
      .catch(function () { cache[c] = []; return []; });
  }

  function html(p, logos, id) {
    var on = p.on ? ' checked' : '';
    var conLogo = p.modo === 'logo';
    var lista = '';
    if (conLogo) {
      if (!logos.length) {
        lista = '<p class="mlogo-nota">Todavía no tienes logotipo guardado en tu ADN. Súbelo en «ADN» y aquí lo eliges.</p>';
      } else {
        var elegido = logos.some(function (l) { return l.id === p.logoId; }) ? p.logoId : logos[0].id;
        lista = '<div class="mlogo-fila mlogo-logos" role="radiogroup" aria-label="Qué logotipo">' +
          logos.map(function (l) {
            return '<label class="mlogo-logo"><input type="radio" name="mlogo-logo-' + id + '" data-k="logoId" value="' + esc(l.id) + '"' +
              (l.id === elegido ? ' checked' : '') + '><img src="' + esc(l.dataUrl) + '" alt="" class="mlogo-mini"> ' + esc(l.nombre || 'Logo') + '</label>';
          }).join('') + '</div>';
      }
    }
    return '' +
      '<label class="mlogo-chk"><input type="checkbox" data-k="on"' + on + '> Agregar logotipo o @ a la imagen</label>' +
      '<div class="mlogo-op"' + (p.on ? '' : ' hidden') + '>' +
        '<div class="mlogo-fila" role="radiogroup" aria-label="Qué poner">' +
          '<label><input type="radio" name="mlogo-modo-' + id + '" data-k="modo" value="logo"' + (conLogo ? ' checked' : '') + '> Logotipo</label>' +
          '<label><input type="radio" name="mlogo-modo-' + id + '" data-k="modo" value="arroba"' + (!conLogo ? ' checked' : '') + '> @ de mi marca (en texto)</label>' +
        '</div>' +
        lista +
        '<input type="text" class="mlogo-txt" data-k="arroba" maxlength="40" placeholder="@tumarca" value="' + esc(p.arroba) + '"' + (conLogo ? ' hidden' : '') + '>' +
        '<div class="mlogo-fila" role="radiogroup" aria-label="Dónde va">' +
          '<label><input type="radio" name="mlogo-pos-' + id + '" data-k="pos" value="abajo"' + (p.pos !== 'arriba' ? ' checked' : '') + '> Centrado abajo</label>' +
          '<label><input type="radio" name="mlogo-pos-' + id + '" data-k="pos" value="arriba"' + (p.pos === 'arriba' ? ' checked' : '') + '> Centrado arriba</label>' +
        '</div>' +
        '<p class="mlogo-nota">Siempre con margen para que no se corte al publicar.</p>' +
      '</div>';
  }

  var estilos = false;
  function css() {
    if (estilos) return; estilos = true;
    var s = document.createElement('style');
    s.textContent =
      '.mlogo{font-family:Barlow,sans-serif;color:#1A1A1A;margin:0 0 14px;}' +
      '.mlogo-chk{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;margin:0 0 6px;cursor:pointer;}' +
      '.mlogo-op{display:flex;flex-direction:column;gap:8px;}.mlogo-op[hidden]{display:none;}' +
      '.mlogo-fila{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;}' +
      '.mlogo-fila label{display:flex;align-items:center;gap:6px;cursor:pointer;}' +
      '.mlogo-logo{border:1px solid #D9D9D9;border-radius:10px;padding:4px 8px 4px 4px;}' +
      '.mlogo-mini{width:34px;height:34px;object-fit:contain;background:#F4F4F4;border-radius:6px;}' +
      '.mlogo-txt{width:min(320px,100%);border:1px solid #D9D9D9;border-radius:12px;padding:9px 12px;font-family:Barlow,sans-serif;font-size:14px;}' +
      '.mlogo-txt[hidden]{display:none;}' +
      '.mlogo-nota{font-size:13px;color:#6B6B6B;margin:0;}';
    document.head.appendChild(s);
  }

  function montar(contenedor, c) {
    if (!contenedor) return Promise.resolve();
    css();
    var id = ++uid;
    contenedor.classList.add('mlogo');
    function pintar(logos) {
      var p = leerPref(c);
      contenedor.innerHTML = html(p, logos, id);
    }
    contenedor.__logos = [];
    // Los cambios se leen de las casillas y se guardan por hub.
    contenedor.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !el.dataset || !el.dataset.k) return;
      var p = leerPref(c);
      if (el.dataset.k === 'on') p.on = el.checked;
      if (el.dataset.k === 'modo') p.modo = el.value;
      if (el.dataset.k === 'pos') p.pos = el.value;
      if (el.dataset.k === 'logoId') p.logoId = el.value;
      guardarPref(c, p);
      if (el.dataset.k === 'modo' || el.dataset.k === 'on') pintar(contenedor.__logos || []);
    });
    contenedor.addEventListener('input', function (e) {
      var el = e.target;
      if (!el || el.dataset.k !== 'arroba') return;
      var p = leerPref(c);
      p.arroba = el.value.trim();
      guardarPref(c, p);
    });
    return cargarLogos(c).then(function (logos) {
      contenedor.__logos = logos;
      pintar(logos);
    });
  }

  function payload(c) {
    var p = leerPref(c);
    if (!p.on) return { modo: 'ninguno' };
    if (p.modo === 'arroba') {
      var texto = (p.arroba || '').trim().replace(/^@?/, '@').slice(0, 40);
      if (texto.length > 1) return { modo: 'arroba', texto: texto, posicion: p.pos };
    }
    var out = { modo: 'logo', posicion: p.pos };
    if (p.logoId) out.logoId = p.logoId;
    return out;
  }

  window.MarcaLogo = { montar: montar, payload: payload, logos: cargarLogos };
})();
