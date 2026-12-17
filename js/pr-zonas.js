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
      '.prz-foto{position:relative;width:64px;height:64px;border-radius:12px;overflow:hidden;background:#E4E6DB;flex:0 0 auto;}',
      '.prz-foto img{width:100%;height:100%;object-fit:cover;display:block;}',
      '.prz-x{position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;border:none;background:#0F0E0C;color:#fff;font:700 12px Barlow,sans-serif;cursor:pointer;line-height:22px;padding:0;}',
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

  // o = { FI, avisar(t), alCambiarLaminas(n) } → estado { ref:[], sale:[] } con fotos {mediaType,data,dataUrl}
  function enlazar(box, o) {
    css();
    var z = { ref: ((o.inicial && o.inicial.ref) || []).slice(), sale: ((o.inicial && o.inicial.sale) || []).slice() };
    var pintar = function (k) {
      var cont = box.querySelector('[data-prz-fotos="' + k + '"]'), caja = box.querySelector('[data-prz="' + k + '"]');
      cont.innerHTML = z[k].map(function (r, i) { return '<span class="prz-foto"><img src="' + r.dataUrl + '" alt="Foto ' + (i + 1) + '"><button type="button" class="prz-x" data-prz-x="' + k + ':' + i + '" aria-label="Quitar foto ' + (i + 1) + '">✕</button></span>'; }).join('');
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
            z[k].push(x); o.avisar(''); pintar(k);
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
    box.addEventListener('click', function (e) {
      var x = e.target.closest('[data-prz-x]'); if (!x) return;
      e.preventDefault(); e.stopPropagation();
      var p = x.dataset.przX.split(':'); z[p[0]].splice(+p[1], 1); pintar(p[0]);
    }, true);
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
