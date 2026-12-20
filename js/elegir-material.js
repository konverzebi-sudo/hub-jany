/* «De tu material guardado»: elegir un archivo de las carpetas de «Mis archivos» (el Google Drive de la marca, carpeta
   «Hub de Jefes») para usarlo en otro post sin volver a subirlo. Lo usan Contenido, Anuncios y Diseño con IA.
   Las carpetas salen en el mismo orden que cada quien acomodó en Mis archivos (y aquí también se pueden arrastrar).
   Sin botones nuevos: a cualquier <input type="file" data-em> se le pregunta antes «¿De dónde?»
     · «De tu dispositivo» abre la ventana normal de archivos.
     · «De tu material guardado» abre las carpetas del Drive:
         data-em="img": el archivo entra al mismo input como si se hubiera subido (solo para la IA, no se guarda otra vez).
         data-em="link": el input recibe el evento «em-elegido» (detail = { id, url, titulo, esImagen, mini }) para usar el
         mismo link del Drive; nada se vuelve a subir. Se pueden marcar varios: llega un «em-elegido» por archivo
         (detail.indice, detail.total, detail.ultimo). Con data-em-uno se elige un solo archivo. */
(function () {
  'use strict';
  if (window.elegirMaterial) return;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ponerEstilos() {
    if (document.getElementById('elegir-material-css')) return;
    var s = document.createElement('style');
    s.id = 'elegir-material-css';
    s.textContent =
      '.emt-fondo{position:fixed;inset:0;z-index:2147482000;background:rgba(15,14,12,.55);display:flex;align-items:center;justify-content:center;padding:24px}' +
      '.emt-caja{background:#fff;color:#0F0E0C;border-radius:20px;width:min(760px,100%);max-height:min(86vh,760px);display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:"Barlow",system-ui,sans-serif;overflow:hidden}' +
      '.emt-head{display:flex;align-items:center;gap:12px;padding:20px 24px 12px}' +
      '.emt-head h2{flex:1;margin:0;font-family:"Inter Tight",system-ui,sans-serif;font-weight:800;font-size:22px;line-height:1.2}' +
      '.emt-head h2 span{background:#C9F507;padding:0 6px;border-radius:6px}' +
      '.emt-x{width:40px;height:40px;border-radius:50%;border:1px solid #E4E6DB;background:#fff;font-size:18px;cursor:pointer}' +
      '.emt-filtros{display:flex;flex-wrap:wrap;gap:8px;padding:0 24px 12px}' +
      '.emt-f{font-family:"Barlow",system-ui,sans-serif;font-weight:600;font-size:14px;min-height:36px;padding:6px 14px;border-radius:12px;border:1px solid #E4E6DB;background:#fff;color:#0F0E0C;cursor:pointer}' +
      '.emt-f[aria-pressed="true"]{background:#0F0E0C;color:#fff;border-color:#0F0E0C}' +
      '.emt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;padding:8px 24px 24px;overflow:auto;background:#F6F7F1;border-top:1px solid #E4E6DB}' +
      '.emt-it{display:flex;flex-direction:column;text-align:left;padding:0;border:2px solid transparent;border-radius:14px;background:#fff;cursor:pointer;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08);transition:transform .08s,border-color .12s;font:inherit;color:inherit}' +
      '.emt-it:hover,.emt-it:focus-visible{border-color:#C9F507;outline:none}' +
      '.emt-it:active{transform:scale(.98)}' +
      '.emt-th{aspect-ratio:1/1;background:#E4E6DB;display:flex;align-items:center;justify-content:center;font-size:34px;overflow:hidden}' +
      '.emt-th img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.emt-it{position:relative}' +
      '.emt-it.emt-sel{border-color:#0F0E0C;box-shadow:0 0 0 3px #C9F507}' +
      '.emt-chk{position:absolute;top:8px;right:8px;width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid #C9C9BD;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:transparent}' +
      '.emt-sel .emt-chk{background:#C9F507;border-color:#0F0E0C;color:#0F0E0C}' +
      '.emt-pie{display:flex;align-items:center;gap:12px;justify-content:space-between;padding:14px 24px;border-top:1px solid #E4E6DB;background:#fff;border-radius:0 0 20px 20px}' +
      '.emt-pie span{font-size:14.5px;color:#5D6055}' +
      '.emt-usar{font-family:"Barlow",system-ui,sans-serif;font-weight:800;font-size:16px;min-height:44px;padding:8px 22px;border-radius:999px;border:0;background:#C9F507;color:#0F0E0C;cursor:pointer;box-shadow:0 3px 0 #8FAE00}' +
      '.emt-usar[disabled]{opacity:.45;cursor:default;box-shadow:none}' +
      '.emt-tx{padding:8px 10px 10px}' +
      '.emt-or{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;background:#C9F507;border-radius:6px;padding:1px 6px;margin-bottom:4px}' +
      '.emt-ti{font-size:13.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
      '.emt-vacio{grid-column:1/-1;text-align:center;color:#5D6055;padding:40px 12px;font-size:15px}' +
      '.emt-chica{width:min(460px,100%)}' +
      '.emt-ops{display:grid;gap:12px;padding:4px 24px 24px}' +
      '.emt-op{display:grid;grid-template-columns:44px 1fr;grid-template-rows:auto auto;column-gap:12px;text-align:left;padding:14px 16px;border:1px solid #E4E6DB;border-radius:14px;background:#fff;cursor:pointer;font:inherit;color:#0F0E0C;transition:transform .08s,border-color .12s}' +
      '.emt-op:hover,.emt-op:focus-visible{border-color:#0F0E0C;outline:none}' +
      '.emt-op:active{transform:scale(.98)}' +
      '.emt-op-i{grid-row:1/3;font-size:28px;display:flex;align-items:center;justify-content:center}' +
      '.emt-op b{font-size:16.5px}' +
      '.emt-op small{font-size:13.5px;color:#5D6055;line-height:1.35}' +
      '@media (max-width:560px){.emt-fondo{padding:10px}.emt-grid{grid-template-columns:repeat(2,1fr);padding:8px 14px 18px}.emt-head,.emt-filtros{padding-left:14px;padding-right:14px}}';
    document.head.appendChild(s);
  }

  // Asegura que esté cargada la conexión con Drive (js/nube-drive.js).
  function conNube() {
    if (window.JHNube) return Promise.resolve(window.JHNube);
    return new Promise(function (ok, mal) {
      var sc = document.querySelector('script[src^="/js/nube-drive.js"]');
      if (!sc) { sc = document.createElement('script'); sc.src = '/js/nube-drive.js'; document.head.appendChild(sc); }
      var n = 0; (function esperar() { if (window.JHNube) return ok(window.JHNube); if (++n > 100) return mal(new Error('nube')); setTimeout(esperar, 50); })();
    });
  }
  // Imagen chiquita (dataURL) para la miniatura del post.
  function miniDe(blob) {
    return new Promise(function (res) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 480 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = function () { URL.revokeObjectURL(u); res(''); };
      im.src = u;
    });
  }
  // ¿Este archivo sirve para este input? (según lo que acepta: imágenes, videos o los dos)
  function aceptaDe(input) {
    var a = (input && input.getAttribute('accept')) || '';
    var img = !a || /image/.test(a), vid = !a || /video/.test(a);
    return function (f) { var m = f.mimeType || ''; return (img && /^image\//.test(m)) || (vid && /^video\//.test(m)); };
  }

  // Ventana con las carpetas de Mis archivos. op = { acepta(f), onElegir(f, nube) }
  window.elegirMaterial = function (op) {
    op = op || {};
    ponerEstilos();
    var viejo = document.querySelector('.emt-fondo'); if (viejo) viejo.remove();
    var fondo = document.createElement('div');
    fondo.className = 'emt-fondo';
    fondo.innerHTML =
      '<div class="emt-caja" role="dialog" aria-modal="true" aria-labelledby="emt-t">' +
        '<div class="emt-head"><h2 id="emt-t">Elige de <span>tu material</span></h2><button type="button" class="emt-x" aria-label="Cerrar">✕</button></div>' +
        '<div class="emt-filtros" role="tablist" aria-label="Carpetas"></div>' +
        '<div class="emt-grid"><p class="emt-vacio">⏳ Abriendo tus carpetas…</p></div>' +
        (op.multiple ? '<div class="emt-pie"><span class="emt-cuenta">Toca los archivos que quieras usar</span><button type="button" class="emt-usar" disabled>Usar</button></div>' : '') +
      '</div>';
    var antes = document.activeElement;
    function cerrar() { document.removeEventListener('keydown', teclas, true); fondo.remove(); if (antes && antes.focus) antes.focus(); }
    function teclas(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); } }
    fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
    fondo.querySelector('.emt-x').addEventListener('click', cerrar);
    document.addEventListener('keydown', teclas, true);
    document.body.appendChild(fondo);
    fondo.querySelector('.emt-x').focus();
    var cajaF = fondo.querySelector('.emt-filtros'), grid = fondo.querySelector('.emt-grid');
    var acepta = op.acepta || function () { return true; };
    var N = null, areas = [], actual = null, archivos = [];
    var sel = {}, orden = [];   // elegidos (en el orden en que se tocaron); se conservan al cambiar de carpeta
    function pintarPie() {
      var b = fondo.querySelector('.emt-usar'), t = fondo.querySelector('.emt-cuenta'); if (!b) return;
      var n = orden.length; b.disabled = !n;
      b.textContent = n > 1 ? 'Usar ' + n + ' archivos' : 'Usar';
      t.textContent = n ? n + (n === 1 ? ' elegido' : ' elegidos') + ' · puedes seguir tocando más o cambiar de carpeta' : 'Toca los archivos que quieras usar';
    }
    function mensaje(html) { grid.innerHTML = '<p class="emt-vacio">' + html + '</p>'; }
    function pintarCarpetas() {
      cajaF.innerHTML = areas.map(function (a) {
        return '<button type="button" class="emt-f" role="tab" data-k="' + a.k + '" aria-pressed="' + (a === actual) + '">📁 ' + esc(a.t) + '</button>';
      }).join('');
      N.hacerAcomodable(cajaF, function (keys) {
        N.guardarOrden(keys);
        areas = keys.map(function (k) { return areas.filter(function (a) { return a.k === k; })[0]; });
      });
    }
    function cargar() {
      fondo.querySelectorAll('.emt-f').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === actual.k)); });
      mensaje('⏳ Buscando en «' + esc(actual.t) + '»…');
      N.listar(actual.ruta).then(function (fs) {
        if (!document.body.contains(fondo)) return;
        archivos = fs.filter(acepta);
        if (!archivos.length) return mensaje('No hay archivos que sirvan aquí en «' + esc(actual.t) + '». Prueba otra carpeta.');
        grid.innerHTML = archivos.map(function (f, i) {
          var src = N.miniGrande(f, 400), vid = /^video\//.test(f.mimeType || '');
          return '<button type="button" class="emt-it' + (op.multiple && sel[f.id] ? ' emt-sel' : '') + '" data-i="' + i + '" title="' + (op.multiple ? 'Marcar este archivo' : 'Usar este archivo') + '"' + (op.multiple ? ' aria-pressed="' + !!sel[f.id] + '"' : '') + '>' + (op.multiple ? '<span class="emt-chk" aria-hidden="true">✓</span>' : '') +
            '<span class="emt-th">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer" data-i="' + i + '">' : (vid ? '🎬' : '🖼️')) + '</span>' +
            '<span class="emt-tx">' + (vid ? '<span class="emt-or">Video</span>' : '') + '<span class="emt-ti">' + esc(f.name) + '</span></span></button>';
        }).join('');
        // Si la miniatura de Google no carga, se baja la imagen.
        grid.querySelectorAll('img[data-i]').forEach(function (im) {
          im.addEventListener('error', function () {
            var f = archivos[+im.dataset.i];
            if (!/^image\//.test(f.mimeType || '')) { im.replaceWith('🎬'); return; }
            N.bajarBlob(f.id).then(function (b) { im.src = URL.createObjectURL(b); }).catch(function () { im.replaceWith('🖼️'); });
          }, { once: true });
        });
      }).catch(function (e) {
        if (e && e.message === 'sesion') return pedirConexion();
        mensaje('No pude abrir la carpeta. Intenta de nuevo.');
      });
    }
    function pedirConexion() {
      grid.innerHTML = '<p class="emt-vacio">Para ver tu material, conecta tu Google Drive.<br><br><button type="button" class="emt-f" data-conectar style="background:#C9F507;border-color:#C9F507">Conectar mi Drive</button></p>';
    }
    cajaF.addEventListener('click', function (e) {
      var b = e.target.closest('.emt-f'); if (!b) return;
      actual = areas.filter(function (a) { return a.k === b.dataset.k; })[0]; cargar();
    });
    grid.addEventListener('click', function (e) {
      if (e.target.closest('[data-conectar]')) { N.conectar().then(cargar).catch(function () { mensaje('No se pudo conectar tu Drive. Intenta de nuevo.'); }); return; }
      var b = e.target.closest('.emt-it'); if (!b) return;
      var f = archivos[+b.dataset.i]; if (!f) return;
      if (op.multiple) {
        if (sel[f.id]) { delete sel[f.id]; orden = orden.filter(function (id) { return id !== f.id; }); }
        else { sel[f.id] = f; orden.push(f.id); }
        b.classList.toggle('emt-sel', !!sel[f.id]); b.setAttribute('aria-pressed', String(!!sel[f.id]));
        pintarPie(); return;
      }
      cerrar();
      if (typeof op.onElegir === 'function') op.onElegir(f, N);
    });
    var bUsar = fondo.querySelector('.emt-usar');
    if (bUsar) bUsar.addEventListener('click', function () {
      var fs = orden.map(function (id) { return sel[id]; }).filter(Boolean); if (!fs.length) return;
      cerrar();
      if (typeof op.onElegirVarios === 'function') op.onElegirVarios(fs, N);
      else fs.forEach(function (f) { if (typeof op.onElegir === 'function') op.onElegir(f, N); });
    });
    conNube().then(function (nube) {
      N = nube; areas = N.areasOrdenadas(); actual = areas[0];
      pintarCarpetas();
      if (!N.conectadoAhora()) return pedirConexion();
      cargar();
    }).catch(function () { mensaje('No pude abrir tus carpetas. Recarga la página e intenta de nuevo.'); });
  };

  // ── «¿De dónde?» antes de abrir la ventana de archivos ──
  function preguntarOrigen(input) {
    ponerEstilos();
    var viejo = document.querySelector('.emt-fondo'); if (viejo) viejo.remove();
    var fondo = document.createElement('div');
    fondo.className = 'emt-fondo';
    fondo.innerHTML =
      '<div class="emt-caja emt-chica" role="dialog" aria-modal="true" aria-labelledby="emt-q">' +
        '<div class="emt-head"><h2 id="emt-q">¿De dónde lo <span>tomamos</span>?</h2><button type="button" class="emt-x" aria-label="Cerrar">✕</button></div>' +
        '<div class="emt-ops">' +
          '<button type="button" class="emt-op" data-op="disp"><span class="emt-op-i" aria-hidden="true">📱</span><b>De tu dispositivo</b><small>Sube un archivo de tu compu o celular.</small></button>' +
          '<button type="button" class="emt-op" data-op="mat"><span class="emt-op-i" aria-hidden="true">🗂️</span><b>De tu material guardado</b><small>Elige de las carpetas de Mis archivos, sin volver a subirlo.</small></button>' +
          (input.hasAttribute('data-em-link') ? '<button type="button" class="emt-op" data-op="link"><span class="emt-op-i" aria-hidden="true">🔗</span><b>Un link</b><small>Pega el link de Drive, YouTube, Instagram…</small></button>' : '') +
        '</div>' +
      '</div>';
    function cerrar() { document.removeEventListener('keydown', teclas, true); fondo.remove(); }
    function teclas(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); } }
    fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
    fondo.querySelector('.emt-x').addEventListener('click', cerrar);
    fondo.querySelector('[data-op="disp"]').addEventListener('click', function () {
      cerrar(); input.__emPasa = true; input.click();
    });
    fondo.querySelector('[data-op="mat"]').addEventListener('click', function () {
      cerrar();
      var modo = input.getAttribute('data-em');
      window.elegirMaterial({
        acepta: aceptaDe(input), multiple: !input.hasAttribute('data-em-uno') && (modo === 'link' || input.multiple),
        onElegir: function (f, N) { entregar(input, f, N, modo); },
        onElegirVarios: function (fs, N) { entregarVarios(input, fs, N, modo); }
      });
    });
    var bLink = fondo.querySelector('[data-op="link"]');
    if (bLink) bLink.addEventListener('click', function () {
      // El mismo cuadro pide el link; al aceptarlo, el input recibe «em-link» (detail = { url }).
      fondo.querySelector('.emt-ops').innerHTML =
        '<input type="text" class="emt-url" placeholder="Pega aquí el link…" aria-label="Link del material" style="width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #E4E6DB;border-radius:12px;font:inherit;font-size:16px">' +
        '<button type="button" class="emt-op emt-ok" style="grid-template-columns:1fr;text-align:center;background:#C9F507;border-color:#C9F507"><b>Agregar link</b></button>';
      var u = fondo.querySelector('.emt-url'), ok = fondo.querySelector('.emt-ok');
      var listo = function () { var v = u.value.trim(); if (!v) { u.focus(); return; } cerrar(); input.dispatchEvent(new CustomEvent('em-link', { detail: { url: v } })); };
      ok.addEventListener('click', listo);
      u.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); listo(); } });
      u.focus();
    });
    document.addEventListener('keydown', teclas, true);
    document.body.appendChild(fondo);
    fondo.querySelector('[data-op="mat"]').focus();
  }
  // Entrega el archivo elegido: como link del Drive (data-em="link") o como archivo para el input (data-em="img").
  function avisoFlotante(t) {
    var el = document.getElementById('emt-aviso');
    if (!el) { el = document.createElement('div'); el.id = 'emt-aviso'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147482100;background:#0F0E0C;color:#fff;border-radius:999px;padding:10px 18px;font:600 14px Barlow,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)'; document.body.appendChild(el); }
    el.textContent = t; el.hidden = !t;
  }
  function entregar(input, f, N, modo, pos) {
    pos = pos || { indice: 0, total: 1 };
    var esImg = /^image\//.test(f.mimeType || '');
    avisoFlotante('⏳ Trayendo «' + f.name + '» de tu Drive…');
    if (modo === 'link') {
      var it = { id: f.id, url: N.linkDe(f.id), titulo: f.name, esImagen: esImg, mini: '', indice: pos.indice, total: pos.total, ultimo: pos.indice === pos.total - 1 };
      var listo = esImg ? N.bajarBlob(f.id).then(miniDe).then(function (m) { it.mini = m; }).catch(function () {}) : Promise.resolve();
      return listo.then(function () {
        avisoFlotante('');
        input.dispatchEvent(new CustomEvent('em-elegido', { detail: it, cancelable: true }));
      });
    }
    N.bajarBlob(f.id).then(function (blob) {
      avisoFlotante('');
      var file = new File([blob], f.name, { type: f.mimeType || blob.type });
      var dt = new DataTransfer(); dt.items.add(file);
      input.files = dt.files;
      input.__deDrive = true; input.dispatchEvent(new Event('change', { bubbles: true }));
    }).catch(function () { avisoFlotante('⚠️ No pude traer el archivo. Intenta de nuevo.'); setTimeout(function () { avisoFlotante(''); }, 3500); });
  }
  // Varios archivos de una vez: como links (uno por uno, en orden) o como archivos juntos en el mismo input (si acepta varios).
  function entregarVarios(input, fs, N, modo) {
    if (modo === 'link') {
      return fs.reduce(function (p, f, i) { return p.then(function () { return entregar(input, f, N, modo, { indice: i, total: fs.length }); }); }, Promise.resolve());
    }
    var lista = input.multiple ? fs : fs.slice(0, 1);
    avisoFlotante('⏳ Trayendo ' + lista.length + (lista.length === 1 ? ' archivo' : ' archivos') + ' de tu Drive…');
    Promise.all(lista.map(function (f) { return N.bajarBlob(f.id).then(function (blob) { return new File([blob], f.name, { type: f.mimeType || blob.type }); }); })).then(function (files) {
      avisoFlotante('');
      var dt = new DataTransfer(); files.forEach(function (x) { dt.items.add(x); });
      input.files = dt.files;
      input.__deDrive = true; input.dispatchEvent(new Event('change', { bubbles: true }));
    }).catch(function () { avisoFlotante('⚠️ No pude traer los archivos. Intenta de nuevo.'); setTimeout(function () { avisoFlotante(''); }, 3500); });
  }
  document.addEventListener('click', function (e) {
    var input = e.target;
    if (!input || input.tagName !== 'INPUT' || input.type !== 'file' || !input.hasAttribute('data-em')) return;
    if (input.__emPasa) { input.__emPasa = false; return; }
    e.preventDefault();
    preguntarOrigen(input);
  }, true);

  window.elegirMaterial.aArchivo = function (dataUrl, nombre) {
    var m = String(dataUrl).match(/^data:([^;,]+)(;base64)?,(.*)$/);
    if (!m) return null;
    var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var ext = (m[1].split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    return new File([arr], (nombre || 'material') + '.' + ext, { type: m[1] });
  };
})();
