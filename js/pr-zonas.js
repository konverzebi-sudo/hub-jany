// Dos cuadros de material + barrita de láminas para «Imágenes / Carrusel con IA» (Jefe de Contenido y Jefe de Anuncios).
//   · «Material de referencia»: fotos que guían la idea y el estilo (la IA hace algo nuevo parecido).
//   · «Material que sí o sí quiero que salga»: el producto, la persona o el objeto que debe aparecer tal cual.
// Se arrastran, se pegan con Ctrl+V (van a referencia) o se eligen tocando el cuadro (también desde Mis archivos).
// La barrita de láminas (solo carrusel) usa los mismos data-pr-lam / data-pr-num / data-pr-menos / data-pr-mas de antes.
(function (g) {
  'use strict';
  var MAX = { ref: 6, sale: 3 };
  var TITULO = { ref: 'Material de referencia', sale: 'Material que sí o sí quiero que salga' };

  function css() {
    if (document.getElementById('prz-css')) return;
    var s = document.createElement('style'); s.id = 'prz-css';
    s.textContent = [
      '.pr-box>.pr-ajuste{flex:0 0 auto;width:100%;box-sizing:border-box;}',
      '.prz-zonas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;}',
      '.prz-col{display:flex;flex-direction:column;gap:8px;min-width:0;}',
      '.prz-t{font:800 15px "Inter Tight",sans-serif;color:#0F0E0C;}',
      '.prz-zona{position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;min-height:92px;padding:12px;border:1.5px dashed #CFD2C4;border-radius:16px;background:#F6F7F1;cursor:pointer;transition:.15s;}',
      '.prz-zona:hover,.prz-zona.sobre{border-color:#0F0E0C;background:#fff;}',
      '.prz-zona:focus-within{outline:2px solid #0F0E0C;outline-offset:2px;}',
      '.prz-vacia{display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;font:600 14px Barlow,sans-serif;color:#5D6055;}',
      '.prz-vacia small{font:500 12px Barlow,sans-serif;color:#8A8D80;}',
      '.prz-zona.con .prz-vacia{display:none;}',
      '.prz-zonas .prz-fotos{display:contents;}',
      '.prz-zonas .prz-zona .prz-foto{position:relative;display:block;width:64px;height:64px;max-width:64px;border-radius:12px;overflow:hidden;background:#E4E6DB;flex:0 0 auto;cursor:zoom-in;}',
      '.prz-zonas .prz-zona .prz-foto img{position:static;display:block;width:64px;height:64px;max-width:none;object-fit:cover;pointer-events:none;-webkit-user-drag:none;}',
      '.prz-menu{position:fixed;z-index:99999;background:#fff;border:1px solid #CFD2C4;border-radius:12px;box-shadow:0 6px 22px rgba(0,0,0,.2);padding:6px;display:flex;flex-direction:column;min-width:190px;font:600 14px Barlow,sans-serif;}',
      '.prz-menu button{border:none;background:none;text-align:left;padding:8px 10px;border-radius:8px;cursor:pointer;color:#0F0E0C;font:inherit;}',
      '.prz-menu button:hover{background:#F1FFB8;}',
      '.prz-visor{position:fixed;inset:0;z-index:99998;background:rgba(15,14,12,.82);display:flex;align-items:center;justify-content:center;padding:24px;}',
      '.prz-visor img{max-width:min(92vw,900px);max-height:84vh;border-radius:14px;background:#fff;}',
      '.prz-visor-x{position:absolute;top:16px;right:16px;width:40px;height:40px;border-radius:50%;border:none;background:#fff;color:#0F0E0C;font:800 18px Barlow,sans-serif;cursor:pointer;}',
      '.prz-mas{width:64px;height:64px;border-radius:12px;border:1.5px dashed #A4B41C;display:flex;align-items:center;justify-content:center;font:800 22px "Inter Tight",sans-serif;color:#5D6055;}',
      '.prz-zona:not(.con) .prz-mas,.prz-zona.lleno .prz-mas{display:none;}',
      '.prz-abajo{display:flex;align-items:center;gap:16px;flex-wrap:wrap;}',
      '.prz-lam{flex:1 1 240px;min-width:220px;display:flex;flex-direction:column;align-items:stretch;gap:6px;}',
      '.prz-lam[hidden]{display:none;}',
      '.prz-pista{position:relative;height:44px;display:flex;align-items:center;}',
      '.prz-barra{position:absolute;left:4px;right:22px;height:16px;border-radius:100px;background:#0F0E0C;}',
      '.prz-bola{position:absolute;top:0;width:44px;height:44px;margin-left:-22px;border-radius:50%;background:#C9F507;color:#0F0E0C;display:flex;align-items:center;justify-content:center;font:800 18px "Inter Tight",sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.18);pointer-events:none;z-index:2;}',
      '.prz-max{position:absolute;right:0;width:40px;height:40px;border-radius:50%;background:#E4E6DB;color:#8A8D80;display:flex;align-items:center;justify-content:center;font:800 15px "Inter Tight",sans-serif;z-index:1;}',
      '.prz-rango{position:absolute;left:0;right:22px;top:0;height:44px;margin:0;opacity:0;cursor:pointer;z-index:3;}',
      '.prz-rango:focus-visible+.prz-bola{outline:3px solid #0F0E0C;outline-offset:2px;}',
      '.prz-pasos{display:flex;align-items:center;justify-content:center;gap:14px;}',
      '.prz-pasos button{border:none;background:none;width:32px;height:32px;font:800 22px "Inter Tight",sans-serif;cursor:pointer;color:#0F0E0C;border-radius:50%;}',
      '.prz-pasos button:hover{background:#F6F7F1;}',
      '.prz-pasos b{font:700 16px Barlow,sans-serif;min-width:84px;text-align:center;}',
      '.prz-btns{display:flex;gap:10px;flex-wrap:wrap;margin-left:auto;}',
      '.prz-lam[hidden]+.prz-btns{margin-left:0;}',
      '@media (max-width:640px){.prz-zonas{grid-template-columns:1fr;}.prz-btns{margin-left:0;}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function zona(k) {
    return '<div class="prz-col"><div class="prz-t" id="prz-t-' + k + '">' + TITULO[k] + '</div>' +
      '<label class="prz-zona" data-prz="' + k + '" aria-labelledby="prz-t-' + k + '">' +
        '<input type="file" data-em="img" accept="image/png,image/jpeg,image/webp" multiple hidden data-prz-file="' + k + '">' +
        '<span class="prz-vacia">☁️ Arrastra y suelta tus imágenes aquí<small>o toca para elegir' + (k === 'ref' ? ' · Ctrl+V para pegar' : '') + '</small></span>' +
        '<span class="prz-fotos" data-prz-fotos="' + k + '"></span><span class="prz-mas" aria-hidden="true">+</span>' +
      '</label></div>';
  }

  // o = { lamVisible, laminas, min, max }
  function html(o) {
    return '<div class="prz-zonas">' + zona('ref') + zona('sale') + '</div>' +
      '<input type="text" class="pr-ajuste" data-pr-ajuste placeholder="Toma en cuenta que… (opcional)" aria-label="Toma en cuenta que (opcional)">' +
      '<div class="prz-abajo">' +
        '<div class="prz-lam" data-pr-lam' + (o.lamVisible ? '' : ' hidden') + '>' +
          '<div class="prz-pista"><div class="prz-barra"></div>' +
            '<input type="range" class="prz-rango" data-prz-rango min="' + o.min + '" max="' + o.max + '" step="1" value="' + o.laminas + '" aria-label="Número de láminas">' +
            '<span class="prz-bola" data-prz-bola>' + o.laminas + '</span><span class="prz-max">' + o.max + '</span></div>' +
          '<div class="prz-pasos"><button type="button" data-pr-menos aria-label="Menos láminas">−</button><b data-pr-num>' + o.laminas + ' láminas</b><button type="button" data-pr-mas aria-label="Más láminas">+</button></div>' +
        '</div>' +
        '<div class="prz-btns"><button type="button" class="pr-go" data-pr-go>✨ Diseñar con IA</button>' +
        '<button type="button" class="pr-prompt" data-pr-prompt title="Te armo el texto para pegarlo en la app de imágenes que tú uses">📋 Hacer prompt</button></div>' +
      '</div>';
  }

  // Mueve la bolita al número de láminas.
  function lam(box, n) {
    var r = box.querySelector('[data-prz-rango]'), b = box.querySelector('[data-prz-bola]'), t = box.querySelector('[data-pr-num]');
    if (t) t.textContent = n + ' láminas';
    if (!r || !b) return;
    r.value = n; b.textContent = n;
    var min = +r.min, max = +r.max, p = max > min ? (n - min) / (max - min) : 0;
    // La bolita va dentro de la barra (sin pasar el círculo gris del máximo).
    b.style.left = 'calc(22px + (100% - 84px) * ' + p.toFixed(4) + ')';
  }

  function leer(f) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(f); }); }

  // Respaldo: toda foto que entra desde la computadora se guarda también en el Drive, carpeta «Mis referencias»
  // (si el Drive ya está conectado; nunca pide conectar solo). El nombre lleva el tamaño para no subir dos veces la misma.
  function respaldar(f, o) {
    var N = g.JHNube;
    if (!N || !N.conectadoAhora || !N.conectadoAhora() || !f || !f.size) return;
    var ext = ((/\.(png|jpe?g|webp)$/i.exec(f.name || '') || [])[0] || ('.' + (f.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'))).toLowerCase();
    var base = String(f.name || 'foto').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '').trim().slice(0, 50) || 'foto';
    var nombre = base + '-' + f.size + ext;
    N.listar(N.CARPETAS.misref).then(function (fs) {
      if (fs.some(function (x) { return x.name === nombre; })) return;
      return N.subir(f, nombre, N.CARPETAS.misref).then(function () { if (o.avisar) o.avisar('✅ También quedó guardada en tu Drive (Mis referencias).'); });
    }).catch(function () { /* el respaldo nunca estorba: la foto ya está en el anuncio */ });
  }

  // o = { FI, avisar(t), alCambiarLaminas(n) } → estado { ref:[], sale:[] } con fotos {mediaType,data,dataUrl}
  function enlazar(box, o) {
    css();
    var z = { ref: ((o.inicial && o.inicial.ref) || []).slice(), sale: ((o.inicial && o.inicial.sale) || []).slice() };
    var pintar = function (k) {
      var cont = box.querySelector('[data-prz-fotos="' + k + '"]'), caja = box.querySelector('[data-prz="' + k + '"]');
      cont.innerHTML = z[k].map(function (r, i) { return '<span class="prz-foto" data-prz-i="' + k + ':' + i + '" title="Toca para verla grande · clic derecho o mantén apretado para cambiarla o quitarla"><img src="' + r.dataUrl + '" alt="Foto ' + (i + 1) + '"></span>'; }).join('');
      caja.classList.toggle('con', z[k].length > 0);
      caja.classList.toggle('lleno', z[k].length >= MAX[k]);
    };
    var agregar = function (k, fs) {
      return fs.reduce(function (p, f) {
        return p.then(function () {
          if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) { o.avisar('Usa fotos JPG, PNG o WEBP.'); return; }
          if (z[k].length >= MAX[k]) { o.avisar('En «' + TITULO[k] + '» caben hasta ' + MAX[k] + ' fotos.'); return; }
          return leer(f).then(function (u) { return o.FI.chica(u, 1024); }).then(function (x) {
            if (!x) { o.avisar('No pude leer esa foto.'); return; }
            z[k].push(x); o.avisar(''); pintar(k); respaldar(f, o);
          });
        });
      }, Promise.resolve());
    };
    box.querySelectorAll('[data-prz-file]').forEach(function (inp) {
      inp.addEventListener('change', function (e) { var fs = Array.prototype.slice.call(e.target.files || []); e.target.value = ''; agregar(inp.dataset.przFile, fs); });
    });
    box.querySelectorAll('[data-prz]').forEach(function (caja) {
      var k = caja.dataset.prz;
      caja.addEventListener('dragover', function (e) { e.preventDefault(); caja.classList.add('sobre'); });
      caja.addEventListener('dragleave', function () { caja.classList.remove('sobre'); });
      caja.addEventListener('drop', function (e) { e.preventDefault(); caja.classList.remove('sobre'); agregar(k, Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || [])); });
    });
    // Ver grande, cambiar, agregar o quitar: tocar una foto la abre grande; clic derecho o mantener apretado abre el menú.
    var cerrarMenu = function () { document.querySelectorAll('.prz-menu').forEach(function (m) { m.remove(); }); };
    var verGrande = function (k, i) {
      var r = z[k][i]; if (!r) return;
      var v = document.createElement('div'); v.className = 'prz-visor';
      v.innerHTML = '<img src="' + r.dataUrl + '" alt="Foto"><button type="button" class="prz-visor-x" aria-label="Cerrar">✕</button>';
      v.addEventListener('click', function () { v.remove(); });
      document.body.appendChild(v);
    };
    var elegir = function (k, reemplazar) {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp'; if (reemplazar == null) inp.multiple = true;
      inp.addEventListener('change', function () {
        var fs = Array.prototype.slice.call(inp.files || []); if (!fs.length) return;
        if (reemplazar == null) { agregar(k, fs); return; }
        var f = fs[0]; if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { o.avisar('Usa fotos JPG, PNG o WEBP.'); return; }
        leer(f).then(function (u) { return o.FI.chica(u, 1024); }).then(function (x) { if (x) { z[k][reemplazar] = x; pintar(k); respaldar(f, o); } });
      });
      inp.click();
    };
    var menu = function (x, y, k, i) {
      cerrarMenu();
      var items = [];
      if (i != null) { items.push(['🔍 Ver grande', function () { verGrande(k, i); }]); items.push(['🔄 Cambiar esta foto', function () { elegir(k, i); }]); }
      if (z[k].length < MAX[k]) items.push(['➕ Agregar otra', function () { elegir(k, null); }]);
      if (i != null) items.push(['🗑️ Quitar', function () { z[k].splice(i, 1); pintar(k); }]);
      if (!items.length) return;
      var m = document.createElement('div'); m.className = 'prz-menu';
      items.forEach(function (it) { var b = document.createElement('button'); b.type = 'button'; b.textContent = it[0]; b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); cerrarMenu(); it[1](); }); m.appendChild(b); });
      document.body.appendChild(m);
      m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
      m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
      setTimeout(function () { document.addEventListener('pointerdown', function f(e) { if (m.contains(e.target)) return; m.remove(); document.removeEventListener('pointerdown', f); }); }, 0);
    };
    var dondeFoto = function (e) {
      var f = e.target.closest('[data-prz-i]'); if (!f) return null;
      var p = f.dataset.przI.split(':'); return { k: p[0], i: +p[1] };
    };
    // En fase de captura, para que tocar una foto no abra el selector de archivos del cuadro.
    box.addEventListener('click', function (e) {
      var d = dondeFoto(e); if (!d) return;
      e.preventDefault(); e.stopPropagation();
      if (box.__przLargo) { box.__przLargo = false; return; }
      verGrande(d.k, d.i);
    }, true);
    box.addEventListener('contextmenu', function (e) {
      var caja = e.target.closest('[data-prz]'); if (!caja) return;
      var d = dondeFoto(e); if (!d && !caja.classList.contains('con')) return;
      e.preventDefault(); menu(e.clientX, e.clientY, caja.dataset.prz, d ? d.i : null);
    });
    var tp = null;
    box.addEventListener('pointerdown', function (e) {
      box.__przLargo = false;
      var d = dondeFoto(e); if (!d) return;
      var x = e.clientX, y = e.clientY; clearTimeout(tp);
      tp = setTimeout(function () { box.__przLargo = true; menu(x, y, d.k, d.i); }, 600);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { box.addEventListener(t, function () { clearTimeout(tp); }); });
    box.addEventListener('paste', function (e) {
      if (e.target.closest('[data-pr-retro-txt],[data-pr-prompt-txt]')) return;
      var its = (e.clipboardData && e.clipboardData.items) || [];
      for (var i = 0; i < its.length; i++) { if (its[i].kind === 'file' && /^image\//.test(its[i].type)) { e.preventDefault(); agregar('ref', [its[i].getAsFile()]); return; } }
    });
    if (o.inicial) { pintar('ref'); pintar('sale'); }
    var r = box.querySelector('[data-prz-rango]');
    if (r) {
      r.addEventListener('input', function () { lam(box, +r.value); if (o.alCambiarLaminas) o.alCambiarLaminas(+r.value); });
      lam(box, +r.value);
    }
    return z;
  }

  var parte = function (x) { return { mediaType: x.mediaType, data: x.data }; };
  // Lo que se manda a la IA: la referencia va como «imagen» (crea algo nuevo parecido) y lo que sí debe salir como «material».
  // En carrusel cada lámina usa una foto distinta de cada cuadro (se reparten en orden).
  function cuerpo(z, extra) {
    var lamN = extra && extra.lamina ? extra.lamina.n : 0, o = {};
    if (z.ref.length) o.imagen = parte(z.ref[((lamN || 1) - 1) % z.ref.length]);
    if (z.sale.length) o.material = lamN ? [parte(z.sale[(lamN - 1) % z.sale.length])] : z.sale.slice(0, 3).map(parte);
    return o;
  }
  function todas(z, n) { return z.sale.concat(z.ref).slice(0, n || 4).map(parte); }
  function hay(z) { return z.ref.length + z.sale.length > 0; }

  // Solo los dos cuadros (para el panel de video). nota(z, n) dice a la IA cuáles imágenes SÍ salen y cuáles son solo referencia.
  function soloZonas() { return '<div class="prz-zonas">' + zona('ref') + zona('sale') + '</div>'; }
  function nota(z, n) {
    n = n || 4;
    var ns = Math.min(z.sale.length, n), nr = Math.min(z.ref.length, n - ns), t = [];
    if (ns) t.push('Las primeras ' + ns + ' imagen(es) adjunta(s) son MATERIAL QUE SÍ O SÍ DEBE SALIR en el video, tal cual (la persona, el producto o el lugar con su forma real); intégralas en una escena completa.');
    if (nr) t.push('Las siguientes ' + nr + ' imagen(es) son SOLO REFERENCIA de estilo, composición e ideas: no salen tal cual, haz algo nuevo parecido.');
    return t.join(' ');
  }

  g.PrZonas = { css: css, html: html, enlazar: enlazar, lam: lam, cuerpo: cuerpo, todas: todas, hay: hay, soloZonas: soloZonas, nota: nota };
})(window);
