/* «Elegir de mi material»: galería con el material que ya está guardado en el hub, para usarlo en otro post
   sin volver a subirlo. Lo usan el Jefe de Contenido, el Jefe de Anuncios y el Jefe de Diseño con IA.
   Junta, en vivo y por hub (nada de marca en el código):
     - Posts e historias del Jefe de Contenido (<hub>:agente-contenido): sus links de material y su miniatura.
     - Anuncios del Jefe de Anuncios (<hub>:agente-anuncios): sus links y su miniatura.
     - Imágenes hechas con IA en el Jefe de Diseño (<hub>:productor-galeria-*).
   Uso: window.elegirMaterial({ cliente, soloLinks, soloImagenes, excluirId, onElegir(item) })
     item = { id, titulo, origen, url (link o ''), mini (imagen para ver o ''), esImagen (mini es una imagen guardada) }
   window.elegirMaterial.aArchivo(dataUrl, nombre) → File, para quien necesite el archivo.
   Sin botones nuevos: a cualquier <input type="file" data-em> se le pregunta antes «¿De dónde?»
     · «De tu dispositivo» abre la ventana normal de archivos.
     · «De tu material guardado» abre la galería; la imagen elegida entra al mismo input como si se hubiera subido
       (data-em="img": solo imágenes guardadas). Con data-em="link" el input recibe el evento «em-elegido»
       (detail = item) para usar el mismo link sin volver a subir nada; si nadie lo atiende, entra como imagen. */
(function () {
  'use strict';
  if (window.elegirMaterial) return;

  var CAMPOS_CONTENIDO = [['linkPub', 'Ya publicado'], ['linkFinal', 'Listo para publicar'], ['linkArchivo', 'Para editar'], ['linkVirgen', 'Material virgen']];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function leer(k) {
    return window.storage.get(k).then(function (r) { return r && r.value ? JSON.parse(r.value) : null; }).catch(function () { return null; });
  }
  function esDataImg(s) { return typeof s === 'string' && /^data:image\//.test(s); }
  function esUrlSegura(s) { return typeof s === 'string' && /^https?:\/\//i.test(s.trim()); }

  // Vista chiquita de un link (Drive, YouTube o una imagen directa); si no se puede, se muestra un ícono.
  function vistaDeLink(url) {
    var u = (url || '').trim(); if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    var L; try { L = new URL(u); } catch (e) { return ''; }
    var h = L.hostname.replace(/^www\./, '').toLowerCase(), m, id = null;
    if (/\.(jpe?g|png|gif|webp|avif)$/i.test(L.pathname) || h.endsWith('googleusercontent.com')) return L.toString();
    if (h === 'drive.google.com') { m = L.pathname.match(/\/file\/d\/([\w-]+)/); id = m ? m[1] : L.searchParams.get('id'); if (id && /^[\w-]+$/.test(id)) return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w400'; }
    if (h === 'youtu.be') id = L.pathname.slice(1).split('/')[0];
    else if (h.endsWith('youtube.com')) { id = L.searchParams.get('v'); if (!id && (m = L.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/))) id = m[1]; }
    if (id && /^[\w-]{6,}$/.test(id)) return 'https://img.youtube.com/vi/' + id + '/hqdefault.jpg';
    return '';
  }

  async function juntar(cliente) {
    var out = [];
    var cont = await leer(cliente + ':agente-contenido');
    if (cont) {
      [['contenido', 'Contenido'], ['historias', 'Historias']].forEach(function (t) {
        (Array.isArray(cont[t[0]]) ? cont[t[0]] : []).forEach(function (p) {
          if (!p) return;
          var campo = CAMPOS_CONTENIDO.find(function (c) { return esUrlSegura(p[c[0]]); });
          var mini = esDataImg(p.miniatura) ? p.miniatura : '';
          if (!campo && !mini) return;
          var url = campo ? p[campo[0]].trim() : '';
          out.push({ id: p.id, titulo: p.gancho || 'Sin título', origen: t[1], url: url, mini: mini || vistaDeLink(url), esImagen: !!mini, fecha: p.fecha || '' });
        });
      });
    }
    var anun = await leer(cliente + ':agente-anuncios');
    (Array.isArray(anun) ? anun : []).forEach(function (c) {
      if (!c) return;
      var links = (Array.isArray(c.links) ? c.links : []).map(function (l) { return l && l.url; }).concat(c.link_archivo_final).filter(esUrlSegura);
      var mini = esDataImg(c.miniatura) ? c.miniatura : '';
      if (!links.length && !mini) return;
      var url = links.length ? links[0].trim() : '';
      out.push({ id: c.id, titulo: c.titulo || 'Sin título', origen: 'Campañas', url: url, mini: mini || vistaDeLink(url), esImagen: !!mini, fecha: c.fecha || '' });
    });
    return out;
  }
  async function juntarGaleria(cliente) {
    var idx = await leer(cliente + ':productor-galeria-idx');
    var lista = (Array.isArray(idx) ? idx : []).slice(0, 24);
    var imgs = await Promise.all(lista.map(function (it) {
      return window.storage.get(cliente + ':productor-galeria:' + it.id).then(function (r) { return (r && r.value) || ''; }).catch(function () { return ''; });
    }));
    return lista.map(function (it, i) {
      return esDataImg(imgs[i]) ? { id: 'gal-' + it.id, titulo: 'Imagen hecha con IA', origen: 'Diseños con IA', url: '', mini: imgs[i], esImagen: true, fecha: '' } : null;
    }).filter(Boolean);
  }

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

  window.elegirMaterial = async function (op) {
    op = op || {};
    var cliente = op.cliente || 'jefeshub';
    ponerEstilos();
    var viejo = document.querySelector('.emt-fondo'); if (viejo) viejo.remove();
    var fondo = document.createElement('div');
    fondo.className = 'emt-fondo';
    fondo.innerHTML =
      '<div class="emt-caja" role="dialog" aria-modal="true" aria-labelledby="emt-t">' +
        '<div class="emt-head"><h2 id="emt-t">Elige de <span>tu material</span></h2><button type="button" class="emt-x" aria-label="Cerrar">✕</button></div>' +
        '<div class="emt-filtros" role="group" aria-label="De dónde"></div>' +
        '<div class="emt-grid"><p class="emt-vacio">⏳ Buscando tu material…</p></div>' +
      '</div>';
    var antes = document.activeElement;
    function cerrar() { document.removeEventListener('keydown', teclas, true); fondo.remove(); if (antes && antes.focus) antes.focus(); }
    function teclas(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); } }
    fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
    fondo.querySelector('.emt-x').addEventListener('click', cerrar);
    document.addEventListener('keydown', teclas, true);
    document.body.appendChild(fondo);
    fondo.querySelector('.emt-x').focus();

    var items = [];
    try {
      items = await juntar(cliente);
      if (!op.soloLinks) items = items.concat(await juntarGaleria(cliente));
    } catch (e) {}
    if (!document.body.contains(fondo)) return;
    items = items.filter(function (it) {
      if (op.excluirId && it.id === op.excluirId) return false;
      if (op.soloLinks && !it.url) return false;
      if (op.soloImagenes && !it.esImagen) return false;
      return true;
    });
    var filtro = '';
    var origenes = items.map(function (it) { return it.origen; }).filter(function (o, i, a) { return a.indexOf(o) === i; });
    var cajaF = fondo.querySelector('.emt-filtros'), grid = fondo.querySelector('.emt-grid');
    function pintar() {
      cajaF.innerHTML = origenes.length > 1 ? [''].concat(origenes).map(function (o) {
        return '<button type="button" class="emt-f" data-o="' + esc(o) + '" aria-pressed="' + (o === filtro) + '">' + (o ? esc(o) : 'Todo') + '</button>';
      }).join('') : '';
      var vis = items.filter(function (it) { return !filtro || it.origen === filtro; });
      grid.innerHTML = vis.length ? vis.map(function (it) {
        var i = items.indexOf(it);
        return '<button type="button" class="emt-it" data-i="' + i + '" title="Usar este material">' +
          '<span class="emt-th">' + (it.mini ? '<img src="' + esc(it.mini) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(\'🔗\')">' : '🔗') + '</span>' +
          '<span class="emt-tx"><span class="emt-or">' + esc(it.origen) + '</span><span class="emt-ti">' + esc(it.titulo) + '</span></span></button>';
      }).join('') : '<p class="emt-vacio">' + (op.soloImagenes
        ? 'Todavía no tienes imágenes guardadas. Las miniaturas de tus posts y las imágenes que hagas con IA aparecen aquí.'
        : 'Todavía no tienes material guardado. Lo que subas en tus posts, campañas y diseños aparece aquí.') + '</p>';
    }
    cajaF.addEventListener('click', function (e) { var b = e.target.closest('.emt-f'); if (!b) return; filtro = b.dataset.o; pintar(); });
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('.emt-it'); if (!b) return;
      var it = items[+b.dataset.i]; if (!it) return;
      cerrar();
      if (typeof op.onElegir === 'function') op.onElegir(it);
    });
    pintar();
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
          '<button type="button" class="emt-op" data-op="mat"><span class="emt-op-i" aria-hidden="true">🗂️</span><b>De tu material guardado</b><small>Usa lo que ya subiste en tus posts, campañas o diseños, sin volver a subirlo.</small></button>' +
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
        cliente: window.CLIENTE_ID || (typeof CLIENTE_ID !== 'undefined' ? CLIENTE_ID : ''),
        soloImagenes: modo !== 'link',
        onElegir: function (it) { entregar(input, it); }
      });
    });
    document.addEventListener('keydown', teclas, true);
    document.body.appendChild(fondo);
    fondo.querySelector('[data-op="mat"]').focus();
  }
  function entregar(input, it) {
    if (input.getAttribute('data-em') === 'link') {
      var ev = new CustomEvent('em-elegido', { detail: it, cancelable: true });
      input.dispatchEvent(ev);
      if (ev.defaultPrevented) return;
    }
    if (!it.esImagen) return;
    var f = window.elegirMaterial.aArchivo(it.mini, (it.titulo || 'material').slice(0, 40).replace(/[^\w\u00C0-\u017F -]+/g, '').trim() || 'material');
    if (!f) return;
    try {
      var dt = new DataTransfer(); dt.items.add(f);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) {}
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
