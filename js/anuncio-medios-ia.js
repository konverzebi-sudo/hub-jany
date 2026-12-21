// Diseño con IA dentro de cada anuncio (Jefe de Anuncios): crea la imagen o el video aquí mismo con el prompt del anuncio,
// igual que el panel del Jefe de Contenido. Imagen: mismo generador del Jefe de Diseño con IA (agente 'diseno-imagen').
// Video: se cobra de los créditos del Hub de Jefes; el pedido queda guardado en el anuncio (videosPendientes) y si se
// cierra la ventana se retoma solo al volver a abrir el anuncio. El logo (o el @) se pone encima del video ya hecho.
// Uso: AnuncioMediosIA.montar(host, { tipo:'imagen'|'video', item, cliente, guardar(), nombreBase(), agregarLink(url, nombre) })
(function (g) {
  'use strict';
  var API = '/api/consultor-financiero';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FI = function () { return g.FormatosImagen; };
  var REFS_MAX = { imagen: 6, carrusel: 6, video: 3 };
  // [recorte en FormatosImagen, tamaño que entiende el servidor, nombre]
  var TAMANOS = [['cuadrada', 'cuadrado', 'Cuadrada 1:1'], ['carrusel', 'post', 'Vertical 4:5'], ['historia', 'historia', 'Historia / Reel 9:16']];
  var estado = {}; // por anuncio+tipo: { refs:[], tamano, segundos }
  var enCurso = new Map(); // id del video → { out, item, opts, segundos, prompt }
  var VUELTAS = 240; // 240 × 10 s ≈ 40 min

  function st(item, tipo) {
    var k = item.id + ':' + tipo;
    if (!estado[k]) estado[k] = { refs: [], tamano: 'cuadrada', segundos: 10, laminas: 3 };
    return estado[k];
  }
  function robot(t) { var r = g.__jnPensando; if (!r) return; if (t) r.mostrar(t); else r.ocultar(); }
  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function css() {
    if (document.getElementById('amia-css')) return;
    var s = document.createElement('style'); s.id = 'amia-css';
    s.textContent =
      '.amia{border:1px solid #E5E5E5;border-radius:16px;padding:14px 16px;margin-top:12px;background:#fff;font-family:Barlow,sans-serif;color:#1A1A1A}' +
      '.amia-t{font:800 15px "Inter Tight",sans-serif;margin:0 0 4px}.amia-sub{font-size:13px;color:#5D6055;margin:0 0 10px}' +
      '.amia-fila{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}' +
      '.amia-pill{border:1.5px solid #1A1A1A;background:#fff;border-radius:100px;padding:6px 14px;font:600 13px Barlow,sans-serif;cursor:pointer}' +
      '.amia-pill.on{background:var(--accent,#C0F800)}' +
      '.amia-refs{display:flex;flex-wrap:wrap;gap:8px;border:1.5px dashed #C9C9C9;border-radius:12px;padding:10px;min-height:70px;align-items:center}' +
      '.amia-refs.drag{border-color:#1A1A1A;background:#F1FBCB}' +
      '.amia-th{position:relative;width:64px;height:64px;border-radius:10px;overflow:hidden;border:1px solid #E5E5E5}' +
      '.amia-th img{width:100%;height:100%;object-fit:cover}' +
      '.amia-th button{position:absolute;top:2px;right:2px;width:20px;height:20px;border-radius:50%;border:0;background:#1A1A1A;color:#fff;font-size:11px;cursor:pointer;line-height:20px;padding:0}' +
      '.amia-add{display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:10px;border:1.5px solid #1A1A1A;cursor:pointer;font-size:22px}' +
      '.amia-hint{font-size:12px;color:#5D6055}' +
      '.amia-go{background:var(--accent,#C0F800);color:#1A1A1A;border:2px solid #1A1A1A;border-radius:100px;padding:10px 22px;font:700 15px Barlow,sans-serif;cursor:pointer}' +
      '.amia-go:disabled{opacity:.5;cursor:wait}' +
      '.amia-sec{background:#fff;color:#1A1A1A;border:1px solid #1A1A1A;border-radius:100px;padding:8px 16px;font:600 14px Barlow,sans-serif;cursor:pointer;text-decoration:none;display:inline-block}' +
      '.amia-out{margin-top:12px}.amia-out[hidden]{display:none}' +
      '.amia-res{background:#1A1A1A;border-radius:14px;padding:14px;display:flex;justify-content:center}' +
      '.amia-res img,.amia-res video{max-width:100%;max-height:440px;border-radius:10px;display:block}' +
      '.amia-est{font-size:14px;margin:6px 0}' +
      '.amia-robot{display:flex;justify-content:flex-start;min-height:0}' +
      '.amia-robot .jnp.jnp-en-contenedor{position:static;transform:none;left:auto;bottom:auto;margin:0 0 2px;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;animation:none;pointer-events:none}' +
      '.amia-robot .jnp svg{width:64px;height:auto}' +
      '.amia-robot .jnp .jnp-txt{display:none}' +
      '.amia-barra{height:12px;border-radius:100px;background:#EFEFEA;border:1px solid #1A1A1A;overflow:hidden;margin:8px 0 4px}' +
      '.amia-relleno{height:100%;width:0;background:repeating-linear-gradient(45deg,var(--accent,#C0F800) 0 10px,#d6ff4d 10px 20px);background-size:28px 28px;animation:amiaRaya 1s linear infinite;transition:width .8s}' +
      '@keyframes amiaRaya{to{background-position:28px 0}}' +
      '@media (prefers-reduced-motion:reduce){.amia-relleno{animation:none}}' +
      '.amia-cobro-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:10050;padding:20px}' +
      '.amia-cobro{background:#fff;border-radius:20px;max-width:380px;width:100%;padding:0 0 22px;text-align:center;font-family:Barlow,sans-serif;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.3)}' +
      '.amia-cobro-top{background:var(--accent,#C0F800);padding:22px 20px 10px;font-size:60px;line-height:1}' +
      '.amia-cobro h3{font:800 22px "Inter Tight",sans-serif;margin:12px 20px 6px}.amia-cobro p{margin:0 20px 14px;font-size:16px;line-height:1.4}' +
      '.amia-cobro-btns{display:flex;gap:10px;justify-content:center}';
    document.head.appendChild(s);
  }

  // ─── Fotos de referencia (clic, arrastrar o pegar) ───
  function pintarRefs(host, item, tipo) {
    var s = st(item, tipo), box = host.querySelector('.amia-refs'), max = REFS_MAX[tipo];
    box.innerHTML = s.refs.map(function (r, i) {
      return '<div class="amia-th"><img src="' + r.dataUrl + '" alt="Foto ' + (i + 1) + '"><button type="button" data-amia-x="' + i + '" aria-label="Quitar foto">✕</button></div>';
    }).join('') + (s.refs.length < max ? '<label class="amia-add" title="Agregar fotos">＋<input type="file" accept="image/*" multiple hidden data-amia-file data-em="img"></label>' : '') +
      '<span class="amia-hint">' + s.refs.length + ' de ' + max + ' · arrastra, pega (Ctrl+V) o pícale ＋</span>';
    var inp = box.querySelector('[data-amia-file]');
    if (inp) inp.addEventListener('change', function (e) { var fs = Array.prototype.slice.call(e.target.files || []); e.target.value = ''; agregarRefs(host, item, tipo, fs); });
  }
  function agregarRefs(host, item, tipo, files) {
    var s = st(item, tipo), max = REFS_MAX[tipo];
    var fs = files.filter(function (f) { return f && /^image\//.test(f.type); }).slice(0, max - s.refs.length);
    return fs.reduce(function (p, f) {
      return p.then(function () {
        return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { res(null); }; r.readAsDataURL(f); })
          .then(function (url) { return url && FI() ? FI().chica(url, 1024) : null; })
          .then(function (x) { if (x) s.refs.push(x); });
      });
    }, Promise.resolve()).then(function () { pintarRefs(host, item, tipo); });
  }

  // ─── Imagen ───
  function crearImagen(host, o) {
    var item = o.item, s = st(item, 'imagen'), out = host.querySelector('.amia-out'), btn = host.querySelector('[data-amia-go]');
    var prompt = (item.prompt_imagen || '').trim();
    if (!prompt) { out.hidden = false; out.textContent = '⚠️ Primero crea el prompt de la imagen.'; return; }
    var body = {
      agente: 'diseno-imagen', cliente: o.cliente,
      marca: g.MarcaLogo ? g.MarcaLogo.payload(o.cliente) : undefined,
      tamano: (TAMANOS.find(function (t) { return t[0] === s.tamano; }) || TAMANOS[0])[1],
      prompt: 'Idea visual: ' + prompt,
      post: { titulo: item.titulo || item.hook || '', productoId: item.producto_id || '', formato: item.formato || '', contexto: [item.hook, item.copy_publicacion].filter(Boolean).join('\n\n').slice(0, 2500) }
    };
    if (s.refs.length) {
      body.imagen = { mediaType: s.refs[0].mediaType, data: s.refs[0].data };
      if (s.refs.length > 1) body.material = s.refs.slice(1, 4).map(function (x) { return { mediaType: x.mediaType, data: x.data }; });
    }
    btn.disabled = true; out.hidden = false; out.innerHTML = '<div class="amia-est">⏳ Diseñando tu imagen…</div>'; robot('Diseñando tu imagen…');
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (!x.ok || !x.d || !x.d.image) {
          var m = (x.d && x.d.error) || 'No se pudo crear la imagen.';
          throw new Error(/OPENAI_API_KEY/i.test(m) ? 'La creación de imágenes todavía no está activada en este hub.' : m);
        }
        return FI() && FI().ajustar ? FI().ajustar(x.d.image, s.tamano) : x.d.image;
      })
      .then(function (url) { mostrarImagen(host, o, url); })
      .catch(function (e) { out.innerHTML = '<div class="amia-est">⚠️ ' + esc(e.message) + '</div>'; })
      .then(function () { btn.disabled = false; robot(''); });
  }
  function mostrarImagen(host, o, url) {
    var out = host.querySelector('.amia-out'), nom = (o.nombreBase() || 'anuncio') + '-imagen.png';
    out.innerHTML = '<div class="amia-res"><img src="' + url + '" alt="Imagen del anuncio"></div>' +
      '<div class="amia-fila"><a class="amia-sec" href="' + url + '" download="' + esc(nom) + '">Descargar ↓</a>' +
      '<button type="button" class="amia-go" data-amia-drive>Guardar en mi Drive y usarla en el anuncio</button>' +
      '<button type="button" class="amia-sec" data-amia-otra>↻ Otra versión</button></div><div class="amia-est" data-amia-aviso></div>';
    out.querySelector('[data-amia-otra]').addEventListener('click', function () { crearImagen(host, o); });
    out.querySelector('[data-amia-drive]').addEventListener('click', function (e) {
      e.target.disabled = true;
      fetch(url).then(function (r) { return r.blob(); })
        .then(function (b) { return guardarEnDrive(out, o, b, nom, 'Imagen IA'); })
        .then(function () { e.target.disabled = false; });
    });
  }

  // ─── Carrusel: láminas en orden; desde la 2 se manda la 1 como guía de estilo para que todas combinen ───
  function crearCarrusel(host, o) {
    var item = o.item, s = st(item, 'carrusel'), out = host.querySelector('.amia-out'), btn = host.querySelector('[data-amia-go]');
    var prompt = (item.prompt_imagen || '').trim(), total = s.laminas, imgs = [];
    out.hidden = false;
    if (!prompt) { out.textContent = '⚠️ Primero crea el prompt del carrusel (paso 1).'; return; }
    var pintar = function () {
      out.innerHTML = '<div class="amia-res" style="flex-wrap:wrap;gap:10px">' + Array.from({ length: total }, function (_, i) {
        return imgs[i] ? '<img src="' + imgs[i] + '" alt="Lámina ' + (i + 1) + '" style="width:min(200px,44%)">' : '<div style="width:min(200px,44%);aspect-ratio:4/5;border-radius:10px;background:#333;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px">' + (i < imgs.length ? '⚠️' : 'Diseñando ' + (i + 1) + '/' + total + '…') + '</div>';
      }).join('') + '</div>';
    };
    var pedir = function (n) {
      var body = {
        agente: 'diseno-imagen', cliente: o.cliente, marca: g.MarcaLogo ? g.MarcaLogo.payload(o.cliente) : undefined, tamano: 'carrusel',
        prompt: 'Idea visual: ' + prompt, lamina: { n: n, total: total },
        post: { titulo: item.titulo || item.hook || '', productoId: item.producto_id || '', formato: 'carrusel', contexto: [item.hook, item.copy_publicacion].filter(Boolean).join('\n\n').slice(0, 2500) }
      };
      if (s.refs.length) body.imagen = { mediaType: s.refs[(n - 1) % s.refs.length].mediaType, data: s.refs[(n - 1) % s.refs.length].data };
      if (n > 1 && imgs[0]) body.estilo = { mediaType: 'image/png', data: imgs[0].split(',')[1] };
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { if (!r.ok || !d || !d.image) throw new Error((d && d.error) || 'No se pudo crear la lámina ' + n + '.'); return FI() && FI().ajustar ? FI().ajustar(d.image, 'carrusel') : d.image; }); });
    };
    btn.disabled = true; pintar(); robot('Diseñando tu carrusel…');
    var cadena = Promise.resolve();
    for (var n = 1; n <= total; n++) (function (n) { cadena = cadena.then(function () { return pedir(n).then(function (u) { imgs[n - 1] = u; pintar(); }); }); })(n);
    cadena.then(function () {
      var base = o.nombreBase() || 'anuncio';
      out.insertAdjacentHTML('beforeend', '<div class="amia-fila"><button type="button" class="amia-sec" data-amia-todas>Descargar todas ↓</button><button type="button" class="amia-go" data-amia-drive>Guardar en mi Drive y usarlas en el anuncio</button><button type="button" class="amia-sec" data-amia-otra>↻ Otra versión</button></div><div class="amia-est" data-amia-aviso></div>');
      out.querySelector('[data-amia-todas]').addEventListener('click', function () { imgs.forEach(function (u, i) { var a = document.createElement('a'); a.href = u; a.download = base + '-lamina-' + (i + 1) + '.png'; a.click(); }); });
      out.querySelector('[data-amia-otra]').addEventListener('click', function () { crearCarrusel(host, o); });
      out.querySelector('[data-amia-drive]').addEventListener('click', function (e) {
        e.target.disabled = true;
        imgs.reduce(function (p, u, i) { return p.then(function () { return fetch(u).then(function (r) { return r.blob(); }).then(function (b) { return guardarEnDrive(out, o, b, base + '-lamina-' + (i + 1) + '.png', 'Carrusel ' + (i + 1)); }); }); }, Promise.resolve())
          .then(function () { e.target.disabled = false; });
      });
    }).catch(function (e) {
      out.insertAdjacentHTML('beforeend', '<div class="amia-est">⚠️ ' + esc(/OPENAI_API_KEY/i.test(e.message) ? 'La creación de imágenes todavía no está activada en este hub.' : e.message) + '</div>');
    }).then(function () { btn.disabled = false; robot(''); });
  }

  // ─── Drive: el archivo se guarda en «Anuncios (Campañas)» y queda como link del anuncio (se ve en la vista previa) ───
  // agregar=false: solo se guarda en Drive (botón «Guardar»); agregar=true: además entra al anuncio (botón «Usar en el post»).
  function guardarEnDrive(out, o, blob, nom, etiqueta, agregar) {
    if (agregar === undefined) agregar = true;
    var aviso = out.querySelector('[data-amia-aviso]'), nube = g.JHNube;
    if (!nube) { aviso.textContent = '⚠️ Drive no está disponible en esta página.'; return Promise.resolve(''); }
    aviso.textContent = 'Guardando en tu Drive…';
    return Promise.resolve(nube.conectadoAhora() ? null : nube.conectar())
      .then(function () { return nube.subir(new File([blob], nom, { type: blob.type || 'application/octet-stream' }), nom, nube.CARPETAS.campana); })
      .then(function (r) {
        var link = 'https://drive.google.com/file/d/' + r.id + '/view';
        if (agregar) o.agregarLink(link, etiqueta);
        aviso.innerHTML = (agregar ? '✅ Guardado en tu Drive y agregado al post' : '✅ Guardado en tu Drive') + ' · <a href="' + esc(link) + '" target="_blank" rel="noopener">abrir ↗</a>';
        return link;
      })
      .catch(function (err) { aviso.textContent = '⚠️ No pude guardarlo en tu Drive (' + (err && err.message || 'error') + '). Descárgalo y súbelo en «Archivos del anuncio».'; return ''; });
  }

  // ─── Video ───
  function confirmarCobro(segundos, cantImagenes) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.className = 'amia-cobro-ov';
      ov.innerHTML = '<div class="amia-cobro" role="dialog" aria-modal="true" aria-labelledby="amia-cobro-t"><div class="amia-cobro-top" aria-hidden="true">🤖</div>' +
        '<h3 id="amia-cobro-t">¿Hacemos el video?</h3><p>Este video dura <b>' + segundos + ' segundos</b> y se cobra de tus créditos del Hub de Jefes.</p>' +
        (cantImagenes ? '' : '<p><b>No agregaste imágenes de referencia.</b> Con fotos de tu negocio el video sale mucho mejor. ¿Lo generamos igual?</p>') +
        '<div class="amia-cobro-btns"><button type="button" class="amia-sec" data-no>' + (cantImagenes ? 'Cancelar' : 'Agregar imágenes') + '</button>' +
        '<button type="button" class="amia-go" data-si>' + (cantImagenes ? 'Aceptar' : 'Generar igual') + '</button></div></div>';
      var cerrar = function (v) { document.removeEventListener('keydown', tecla); ov.remove(); resolve(v); };
      var tecla = function (e) { if (e.key === 'Escape') cerrar(false); };
      ov.querySelector('[data-no]').addEventListener('click', function () { cerrar(false); });
      ov.querySelector('[data-si]').addEventListener('click', function () { cerrar(true); });
      ov.addEventListener('click', function (e) { if (e.target === ov) cerrar(false); });
      document.addEventListener('keydown', tecla);
      document.body.appendChild(ov);
      ov.querySelector('[data-si]').focus();
    });
  }
  // Aviso del límite diario: gratis (solo consulta el contador). Devuelve {ok, extra}; ok=false si la persona prefiere esperar a mañana.
  function avisoLimite(o, segundos) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agente: 'diseno-higgsfield', accion: 'estimar', cliente: o.cliente, modo: 'texto', prompt: 'consulta', segundos: segundos, imagenes: [] }) })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (d) {
        var lim = d && d.limiteDiario, usadas = d && d.usadasHoy, tope = (d && d.maximoConExtra) || (lim ? lim * 2 : 0);
        if (!lim || usadas == null || usadas < lim - 1) return { ok: true, extra: false };
        var llegando = usadas === lim - 1, agotado = tope && usadas >= tope;
        return new Promise(function (resolve) {
          var ov = document.createElement('div'); ov.className = 'amia-cobro-ov';
          var txt = llegando
            ? '<h3 id="amia-lim-t">Este es tu último video de hoy</h3><p>Hoy llevas <b>' + usadas + ' de ' + lim + '</b> videos. Después de este llegas a tu límite diario, que cuida tus créditos.</p>'
            : agotado
              ? '<h3 id="amia-lim-t">Ya llegaste al tope de hoy</h3><p>Hoy hiciste <b>' + usadas + ' videos</b>, el máximo permitido por día. Vuelve mañana para hacer más.</p>'
              : '<h3 id="amia-lim-t">Llegaste a tu límite diario</h3><p>Hoy ya hiciste <b>' + usadas + ' de ' + lim + '</b> videos. Puedes esperar a mañana, o continuar y hacer uno más (se cobra de tus créditos; hasta ' + tope + ' videos por día).</p>';
          var btns = llegando
            ? '<button type="button" class="amia-sec" data-no>Cancelar</button><button type="button" class="amia-go" data-si>Continuar</button>'
            : agotado
              ? '<button type="button" class="amia-go" data-no>Entendido</button>'
              : '<button type="button" class="amia-sec" data-no>Esperar a mañana</button><button type="button" class="amia-go" data-si>Continuar de todos modos</button>';
          ov.innerHTML = '<div class="amia-cobro" role="dialog" aria-modal="true" aria-labelledby="amia-lim-t"><div class="amia-cobro-top" aria-hidden="true">🤖</div>' + txt + '<div class="amia-cobro-btns">' + btns + '</div></div>';
          var cerrar = function (v) { document.removeEventListener('keydown', tecla); ov.remove(); resolve({ ok: v, extra: v && !llegando }); };
          var tecla = function (e) { if (e.key === 'Escape') cerrar(false); };
          ov.querySelector('[data-no]').addEventListener('click', function () { cerrar(false); });
          var si = ov.querySelector('[data-si]'); if (si) si.addEventListener('click', function () { cerrar(true); });
          ov.addEventListener('click', function (e) { if (e.target === ov) cerrar(false); });
          document.addEventListener('keydown', tecla);
          document.body.appendChild(ov);
          (si || ov.querySelector('[data-no]')).focus();
        });
      });
  }
  function frase(pct, est) {
    if (est === 'queued') return 'Tu video está en fila, esperando su turno.';
    if (pct < 20) return 'Estamos revisando todos los detalles de tu video.';
    if (pct < 40) return 'Estamos organizando todo el material para comenzar a editar.';
    if (pct < 70) return 'Estamos editando tu obra de arte.';
    return 'Estamos en los últimos detalles de tu video.';
  }
  function progreso(out, transcurrido, est, fijo) {
    var pct = fijo != null ? fijo : Math.min(92, Math.round(92 * (1 - Math.exp(-transcurrido / (7 * 60 * 1000)))));
    if (!out.querySelector('.amia-barra')) out.innerHTML = '<div class="amia-robot" data-robot></div><div class="amia-est" data-t></div><div class="amia-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="amia-relleno"></div></div><small data-p></small>';
    var f = frase(pct, est);
    out.querySelector('[data-t]').textContent = f;
    out.querySelector('.amia-relleno').style.width = pct + '%';
    out.querySelector('.amia-barra').setAttribute('aria-valuenow', String(pct));
    g.__jnPensandoEn = out.querySelector('[data-robot]'); // el robotcito va arriba de la barra, no en un popup
    out.querySelector('[data-p]').textContent = pct + '%' + (fijo == null ? ' · lleva ' + Math.max(1, Math.round(transcurrido / 60000)) + ' min' : '');
    robot(f);
  }
  function err(msg, reintentar) { var e = new Error(msg); e.reintentar = reintentar; return e; }
  function esperarVideo(id, inicio, cliente) {
    var fallas = 0, i = 0;
    function vuelta() {
      if (i++ >= VUELTAS) return Promise.reject(err('El video sigue haciéndose y tarda más de lo normal. Se retoma solo cuando vuelvas a abrir este anuncio.', true));
      return esperar(10000).then(function () {
        var v = enCurso.get(id); if (!v) throw err('Se canceló la espera del video.', false);
        return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agente: 'diseno-higgsfield', accion: 'estado', id: id, cliente: cliente }) })
          .then(function (r) { return r.text(); }).then(function (t) { try { return JSON.parse(t); } catch (e) { return null; } }, function () { return null; })
          .then(function (s) {
            if (!s || typeof s !== 'object' || (!s.error && !s.estado)) {
              if (++fallas >= 6) throw err('No pude consultar cómo va el video: el servidor no está respondiendo bien. El pedido sigue guardado; vuelve a abrir este anuncio en unos minutos.', true);
              return vuelta();
            }
            fallas = 0;
            if (s.error) throw err(s.error, true);
            if (s.estado === 'completed' && s.video) { progreso(v.out, 0, 'completed', 100); return s.video; }
            if (s.estado === 'nsfw') throw err('El generador de video rechazó este pedido por su revisión de contenido (a veces se equivoca con fotos de personas o rostros). No se cobraron créditos. Prueba otra vez con otras fotos o sin fotos, o cambia el prompt y evita gente en primer plano.', false);
            if ((s.estado === 'failed' || s.estado === 'canceled') && /credit|balance|top up/i.test(s.detalle || '')) throw err('Se acabaron los créditos de Higgsfield del Hub de Jefes, por eso no se pudo hacer el video. No es problema de tu prompt ni de tus imágenes. Hay que recargar créditos en la cuenta de Higgsfield y volver a intentarlo.', false);
            if (s.estado === 'failed' || s.estado === 'canceled') throw err('No se pudo hacer el video. No se cobraron créditos.' + (s.detalle ? ' Motivo del generador: ' + s.detalle : ' Prueba con menos imágenes, otra imagen o 10 segundos.'), false);
            progreso(v.out, Date.now() - inicio, s.estado);
            return vuelta();
          });
      });
    }
    return vuelta();
  }
  function quitarPendiente(item, id) {
    item.videosPendientes = (item.videosPendientes || []).filter(function (p) { return p.id !== id; });
    if (!item.videosPendientes.length) delete item.videosPendientes;
  }
  function seguir(id, inicio) {
    var v0 = enCurso.get(id); if (!v0) return;
    esperarVideo(id, inicio, v0.opts.cliente).then(function (url) {
      var v = enCurso.get(id) || v0;
      quitarPendiente(v.item, id);
      v.item.videos = (v.item.videos || []).concat([{ fecha: new Date().toISOString(), segundos: v.segundos, prompt: v.prompt, url: url }]);
      v.opts.guardar();
      return mostrarVideo(v.out, v.opts, url);
    }).catch(function (e) {
      var v = enCurso.get(id) || v0;
      if (e.reintentar !== true) { quitarPendiente(v.item, id); v.opts.guardar(); }
      v.out.innerHTML = '<div class="amia-est">⚠️ ' + esc(e.message) + '</div>';
    }).then(function () { var vf = enCurso.get(id) || v0; if (vf.opts && vf.opts.enPreview) vf.opts.enPreview(false); enCurso.delete(id); g.__jnPensandoEn = null; robot(''); });
  }
  // ─── Capa de texto y cierre (la pone la página sobre el video; Higgsfield hace solo las tomas) ───
  var RE_CAPA = /^[ \t]*TEXTOS PARA LA CAPA[^\n]*$/gim;
  function textosCapa(item) {
    var t = String((item && item.prompt_video) || ''), tx = { gancho: '', frase: '', cta: '', link: '' };
    var g1 = /GANCHO:\s*[«"“]([^»"”\n]+)[»"”]/i.exec(t), f1 = /FRASE:\s*[«"“]([^»"”\n]+)[»"”]/i.exec(t);
    if (g1) tx.gancho = g1[1].trim(); if (f1) tx.frase = f1[1].trim();
    if (item) {
      tx.cta = String(item.cta_boton || '').trim().slice(0, 40);
      tx.link = String(item.link_destino || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '').slice(0, 60);
    }
    return tx;
  }
  function lumin(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return 0.5; var n = parseInt(m[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }
  function sat(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return 0; var n = parseInt(m[1], 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255; return Math.max(r, gg, b) - Math.min(r, gg, b); }
  // Tipografías del ADN (mismos ids que FONT_COMBOS en ADN.html): fuente de títulos, de textos, peso disponible y si van en mayúsculas.
  var FUENTES_ADN = {
    'bold-impact': { t: 'Bebas Neue', x: 'Barlow', w: 400, m: true }, 'modern-clean': { t: 'Montserrat', x: 'Lato', w: 800, m: false },
    'elegant-luxury': { t: 'Playfair Display', x: 'Raleway', w: 700, m: false }, 'sporty-dynamic': { t: 'Oswald', x: 'Roboto', w: 700, m: true },
    'varsity-sport': { t: 'Anton', x: 'Barlow', w: 400, m: true }, 'western-rustic': { t: 'Rye', x: 'Roboto Slab', w: 400, m: false },
    'friendly-rounded': { t: 'Quicksand', x: 'Nunito', w: 700, m: false }, 'tech-digital': { t: 'Space Grotesk', x: 'Barlow', w: 700, m: false },
    'warm-editorial': { t: 'DM Serif Display', x: 'DM Sans', w: 400, m: false },
    'retro-script': { t: 'Pacifico', x: 'Nunito', w: 400, m: false }, 'bold-serif': { t: 'Abril Fatface', x: 'Lato', w: 400, m: false },
    'clean-geometric': { t: 'Poppins', x: 'Inter', w: 700, m: false }
  };
  // Carga la fuente de Google y espera a que esté lista antes de dibujar (si falla, se usa Barlow).
  function cargarFuente(nombre, peso) {
    if (!nombre || !document.fonts) return Promise.resolve();
    var id = 'amia-f-' + nombre.replace(/\W+/g, '');
    if (!document.getElementById(id)) {
      var l = document.createElement('link'); l.id = id; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(nombre).replace(/%20/g, '+') + ':wght@' + peso + '&display=swap';
      document.head.appendChild(l);
    }
    return Promise.race([document.fonts.load(peso + ' 40px "' + nombre + '"'), new Promise(function (r) { setTimeout(r, 4000); })]).catch(function () {});
  }
  // Estilo de marca desde el ADN (brand-book.visual): colores (fondo = el más oscuro, acento = el más vivo) y tipografía elegida.
  // Sin datos guardados: neutros y Barlow, nunca los de otra marca.
  function coloresMarca(cliente) {
    var base = { fondo: '#0B0B0B', acento: '#FFFFFF', fuente: 'Barlow', texto: 'Barlow', peso: 800, mayus: false, tinta: '', botonTxt: '', recto: false, cierre: {} };
    if (!g.storage || !cliente) return Promise.resolve(base);
    return Promise.resolve(g.storage.get(cliente + ':brand-book.visual')).then(function (r) {
      var v = r && r.value ? JSON.parse(r.value) : null, out = Object.assign({}, base);
      var pal = (v && Array.isArray(v.paleta) ? v.paleta : []).map(function (x) { x = typeof x === 'string' ? x : (x && (x.hex || x.color)) || ''; x = String(x).trim(); return /^#[0-9a-f]{6}$/i.test(x) ? x : ''; }).filter(Boolean);
      if (pal.length) {
        var osc = pal.slice().sort(function (a, b) { return lumin(a) - lumin(b); })[0], viv = pal.slice().sort(function (a, b) { return sat(b) - sat(a); })[0];
        out.fondo = lumin(osc) < 0.3 ? osc : base.fondo; out.acento = viv || base.acento;
      }
      // Lo que se eligió a mano en el ADN (Estilo de marca) manda sobre lo deducido.
      var ro = (v && v.roles) || {}, h6 = function (x) { return /^#[0-9a-f]{6}$/i.test(x || '') ? x : ''; };
      if (h6(ro.fondo)) out.fondo = ro.fondo; if (h6(ro.acento)) out.acento = ro.acento; out.tinta = h6(ro.texto); out.botonTxt = h6(ro.boton);
      out.recto = !!(v && v.reglas && v.reglas.boton === 'recto'); out.cierre = (v && v.cierre) || {};
      var f = v && FUENTES_ADN[v.tipografia_combo], rm = v && v.reglas && v.reglas.mayus;
      if (rm === 'si') out.mayus = true; else if (rm === 'no') out.mayus = false;
      if (!f) return out;
      out.fuente = f.t; out.texto = f.x; out.peso = f.w; if (rm !== 'si' && rm !== 'no') out.mayus = !!f.m;
      return Promise.all([cargarFuente(f.t, f.w), cargarFuente(f.x, 700)]).then(function () { return out; });
    }).catch(function () { return base; });
  }
  // Pone sobre el video ya hecho: el gancho (0-2.5 s), la frase clave (a media pantalla) y un cierre con logo, botón y link (últimos 2.5 s).
  // Todo con las letras y colores de la marca y dentro de la zona segura de Reels. Devuelve {blob, ext} o null.
  function videoConLogo(url, aviso, cliente, item) {
    if (!g.MediaRecorder) return Promise.resolve(null);
    var p = (g.MarcaLogo && g.MarcaLogo.payload(cliente)) || { modo: 'ninguno' }, tx = textosCapa(item);
    if (p.modo === 'ninguno' && !tx.gancho && !tx.frase && !tx.cta && !tx.link) return Promise.resolve(null);
    var tipo = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(function (t) { return MediaRecorder.isTypeSupported(t); });
    if (!tipo) return Promise.resolve(null);
    var cargarLogo = p.modo === 'logo'
      ? g.MarcaLogo.logos(cliente).then(function (ls) {
          var l = (ls || []).find(function (x) { return x.id === p.logoId; }) || (ls || [])[0];
          if (!l) return false;
          return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(false); }; im.src = l.dataUrl; });
        })
      : Promise.resolve(null);
    return Promise.all([cargarLogo, coloresMarca(cliente)]).then(function (rs) {
      var logo = rs[0], col = rs[1];
      if (logo === false) return null;
      var ci = col.cierre || {}; // cierre estándar del ADN: solo rellena lo que el anuncio no trae
      if (!tx.cta) tx.cta = String(ci.cta || '').trim().slice(0, 40);
      if (!tx.link) tx.link = String(ci.link || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '').slice(0, 60);
      tx.cierreFrase = String(ci.frase || '').trim().slice(0, 80);
      if (aviso) aviso.textContent = '⏳ Poniendo el texto y el logo de tu marca en el video…';
      return fetch(url).then(function (r) { return r.blob(); }).then(function (fuente) {
        var vid = document.createElement('video'); vid.src = URL.createObjectURL(fuente); vid.playsInline = true;
        return new Promise(function (res, rej) { vid.onloadedmetadata = res; vid.onerror = function () { rej(new Error('No pude leer el video.')); }; }).then(function () {
          var W = vid.videoWidth, H = vid.videoHeight, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
          var c = cv.getContext('2d'), margen = Math.round(H * 0.06), arriba = p.posicion === 'arriba';
          var FUENTE = '"' + col.fuente + '", Barlow, sans-serif', PESO = col.peso, may = function (t) { return col.mayus ? String(t).toUpperCase() : t; };
          var arrAlto = Math.round(H * 0.14), abAlto = Math.round(H * 0.65), lado = Math.round(W * 0.06);
          // Parte el texto en renglones que quepan en el ancho seguro.
          var renglones = function (txt, fs) {
            c.font = PESO + ' ' + fs + 'px ' + FUENTE; var max = W - 2 * lado - Math.round(W * 0.04), ps = txt.split(/\s+/), ls = [], l = '';
            ps.forEach(function (w) { var n = l ? l + ' ' + w : w; if (l && c.measureText(n).width > max) { ls.push(l); l = w; } else l = n; });
            if (l) ls.push(l); return ls;
          };
          var fundido = function (t, ini, fin, suave) { return Math.max(0, Math.min(1, (t - ini) / suave, (fin - t) / suave)); };
          var rect = function (x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
          // Titular con contorno y sombra para que se lea sobre cualquier toma. Devuelve el alto que ocupó.
          var titular = function (txt, yTop, fs, alfa) {
            txt = may(txt); var ls = renglones(txt, fs), lh = Math.round(fs * 1.12);
            c.save(); c.globalAlpha = alfa; c.font = PESO + ' ' + fs + 'px ' + FUENTE; c.textAlign = 'center'; c.textBaseline = 'top'; c.lineJoin = 'round';
            ls.forEach(function (l, k) { var y = yTop + k * lh - Math.round((1 - alfa) * fs * 0.25); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = fs * 0.35; c.lineWidth = fs * 0.16; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(l, W / 2, y); c.shadowBlur = 0; c.fillStyle = '#fff'; c.fillText(l, W / 2, y); });
            c.restore(); return ls.length * lh;
          };
          // Frase clave en una píldora del color de acento de la marca.
          var pildora = function (txt, yTop, fs, alfa) {
            txt = may(txt); var ls = renglones(txt, fs), lh = Math.round(fs * 1.15), ph = Math.round(fs * 0.5), ancho = 0;
            c.save(); c.font = PESO + ' ' + fs + 'px ' + FUENTE; ls.forEach(function (l) { ancho = Math.max(ancho, c.measureText(l).width); });
            var w = Math.min(W - 2 * lado, ancho + ph * 2), h = ls.length * lh + ph, x = (W - w) / 2, y = yTop;
            c.globalAlpha = alfa; c.fillStyle = col.acento; rect(x, y, w, h, col.recto ? 0 : Math.round(fs * 0.45)); c.fill();
            c.fillStyle = col.botonTxt || (lumin(col.acento) > 0.55 ? '#111' : '#fff'); c.textAlign = 'center'; c.textBaseline = 'top';
            ls.forEach(function (l, k) { c.fillText(l, W / 2, y + ph / 2 + k * lh + Math.round(fs * 0.06)); }); c.restore(); return h;
          };
          var logoCaja = function (anchoMax, altoMax) { var lw = anchoMax, lh = Math.round(lw * logo.naturalHeight / logo.naturalWidth); if (lh > altoMax) { lh = altoMax; lw = Math.round(lh * logo.naturalWidth / logo.naturalHeight); } return { w: lw, h: lh }; };
          var dibujar = function () {
            c.drawImage(vid, 0, 0, W, H);
            var dur = vid.duration, t = vid.currentTime, larga = isFinite(dur) && dur > 5, CIERRE = 2.5, tc = larga ? dur - CIERRE : Infinity;
            if (!larga) { // video corto: solo el logo chico, como antes
              if (logo) { var cj = logoCaja(Math.round(W * 0.16), Math.round(H * 0.07)); c.drawImage(logo, (W - cj.w) / 2, (p.posicion === 'arriba' ? arrAlto + Math.round(H * 0.015) : abAlto - Math.round(H * 0.015) - cj.h), cj.w, cj.h); }
              else if (p.modo === 'arroba' && p.texto) { titular(p.texto, abAlto - Math.round(H * 0.06), Math.round(W * 0.04), 1); }
              return;
            }
            // Gancho: primeros 2.5 s, arriba (dentro de la zona segura).
            if (tx.gancho && t < Math.min(2.8, tc)) titular(tx.gancho, arrAlto + Math.round(H * 0.02), Math.round(W * 0.078), fundido(t, -0.1, 2.8, 0.35));
            // Frase clave: a media pantalla, entre el 42% del video y el inicio del cierre.
            var ia = dur * 0.42, fb = tc - 0.2;
            if (tx.frase && t > ia && t < fb) pildora(tx.frase, Math.round(H * 0.5), Math.round(W * 0.062), fundido(t, ia, fb, 0.35));
            // Cierre: tarjeta con el fondo de la marca, logo, botón y link.
            if (t >= tc) {
              var al = Math.min(1, (t - tc) / 0.4);
              c.save(); c.globalAlpha = al; c.fillStyle = col.fondo; c.fillRect(0, 0, W, H);
              var y = Math.round(H * 0.24);
              if (logo) { var cl = logoCaja(Math.round(W * 0.46), Math.round(H * 0.13)); c.drawImage(logo, (W - cl.w) / 2, y, cl.w, cl.h); y += cl.h + Math.round(H * 0.045); }
              else if (p.modo === 'arroba' && p.texto) { var hh = titular(p.texto, y, Math.round(W * 0.07), al); y += hh + Math.round(H * 0.035); }
              if (tx.cierreFrase) { y += titular(tx.cierreFrase, y, Math.round(W * 0.06), al) + Math.round(H * 0.025); }
              if (tx.cta) { y += pildora(tx.cta, y, Math.round(W * 0.056), al) + Math.round(H * 0.025); }
              if (tx.link) { c.globalAlpha = al * 0.9; c.fillStyle = col.tinta || (lumin(col.fondo) < 0.5 ? '#fff' : '#111'); c.font = '700 ' + Math.round(W * 0.04) + 'px "' + col.texto + '", Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(tx.link, W / 2, y); }
              c.restore();
            }
          };
          var flujo = cv.captureStream(30);
          try { var ac = new (g.AudioContext || g.webkitAudioContext)(); ac.resume(); var dest = ac.createMediaStreamDestination(); ac.createMediaElementSource(vid).connect(dest); dest.stream.getAudioTracks().forEach(function (t) { flujo.addTrack(t); }); } catch (e) {}
          var partes = [], rec = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: 8000000 });
          rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
          var listo = new Promise(function (res) { rec.onstop = res; });
          var cuadro = function () { if (vid.ended) return; dibujar(); if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback(cuadro); else requestAnimationFrame(cuadro); };
          dibujar(); rec.start(500);
          return vid.play().then(function () { cuadro(); return new Promise(function (res) { vid.onended = res; }); })
            .then(function () { dibujar(); rec.stop(); return listo; })
            .then(function () { URL.revokeObjectURL(vid.src); var b = new Blob(partes, { type: tipo.split(';')[0] }); return b.size ? { blob: b, ext: tipo.indexOf('video/mp4') === 0 ? 'mp4' : 'webm' } : null; });
        });
      });
    });
  }
  function mostrarVideo(out, o, url) {
    out.innerHTML = '<div class="amia-res"><video controls playsinline src="' + esc(url) + '"></video></div>' +
      '<div class="amia-fila"><a class="amia-sec" data-amia-bajar href="' + esc(url) + '" target="_blank" rel="noopener">⬇ Descargar</a>' +
      '<button type="button" class="amia-sec" data-amia-guardar>☁ Guardar</button>' +
      '<button type="button" class="amia-go" data-amia-usar>✅ Usar en el post</button></div><div class="amia-est" data-amia-aviso></div>' +
      '<p class="amia-hint">¿Le cambiarías algo? Escríbelo en «¿Qué le cambiarías al prompt?», mejora el prompt y vuelve a hacer el video.</p>';
    var aviso = out.querySelector('[data-amia-aviso]'), final = { blob: null, ext: 'mp4' };
    return videoConLogo(url, aviso, o.cliente, o.item).then(function (x) {
      aviso.textContent = '';
      if (x) {
        final = x; var u = URL.createObjectURL(x.blob);
        out.querySelector('video').src = u;
        var a = out.querySelector('[data-amia-bajar]'); a.href = u; a.removeAttribute('target'); a.setAttribute('download', (o.nombreBase() || 'anuncio') + '-video.' + x.ext); a.textContent = '⬇ Descargar';
      }
    }).catch(function (e) { aviso.textContent = '⚠️ No pude poner el logo (' + e.message + '). Te dejo el video sin logo.'; })
      .then(function () {
        // Tres botones distintos: Descargar (a tu equipo), Guardar (solo a tu Drive) y Usar en el post (entra al anuncio).
        var linkDrive = '', bG = out.querySelector('[data-amia-guardar]'), bU = out.querySelector('[data-amia-usar]');
        var subir = function (agregar) {
          return Promise.resolve(final.blob || fetch(url).then(function (r) { return r.blob(); }))
            .then(function (b) { return guardarEnDrive(out, o, b, (o.nombreBase() || 'anuncio') + '-video.' + final.ext, 'Video IA', agregar); });
        };
        bG.addEventListener('click', function () {
          if (linkDrive) { aviso.innerHTML = '✅ Ya está en tu Drive · <a href="' + esc(linkDrive) + '" target="_blank" rel="noopener">abrir ↗</a>'; return; }
          bG.disabled = true;
          subir(false).then(function (l) { linkDrive = l || ''; if (l) bG.textContent = '✓ Guardado'; bG.disabled = false; });
        });
        bU.addEventListener('click', function () {
          bU.disabled = true;
          var listo = function (l) { if (l) { linkDrive = l; bG.textContent = '✓ Guardado'; bU.textContent = '✓ Ya está en el post'; } else bU.disabled = false; };
          if (linkDrive) { o.agregarLink(linkDrive, 'Video IA'); aviso.textContent = '✅ Agregado al post'; listo(linkDrive); return; }
          subir(true).then(listo);
        });
      });
  }
  function hacerVideo(host, o) {
    var s = st(o.item, 'video');
    hacerVideoEn(host.querySelector('.amia-out'), host.querySelector('[data-amia-go]'), o, o.item.prompt_video, s.segundos, s.refs);
  }
  // Hace el video con el prompt, los segundos y las fotos que se le den; lo muestra en «out» (barra, video, logo y Drive).
  function hacerVideoEn(out, btn, o, prompt, segundos, refs) {
    var item = o.item; prompt = (prompt || '').replace(RE_CAPA, '').trim(); refs = refs || [];
    css(); out.hidden = false;
    if (!prompt) { out.textContent = '⚠️ Primero crea el prompt del video.'; return; }
    if (segundos > 15 && !refs.length) { out.textContent = '⚠️ Para más de 15 segundos agrega imágenes: sin imágenes el video llega hasta 15 s.'; return; }
    var extra = false;
    avisoLimite(o, segundos).then(function (a) { extra = !!a.extra; return a.ok ? confirmarCobro(segundos, refs.length) : false; }).then(function (ok) {
      if (!ok) return;
      if (btn) btn.disabled = true; if (o.enPreview) o.enPreview(true);
      out.innerHTML = '<div class="amia-robot" data-robot></div><div class="amia-est">⏳ Enviando tu video…</div>';
      g.__jnPensandoEn = out.querySelector('[data-robot]'); // primero el lugar, después el robot: así nace dentro del panel y no flotando
      robot('Tu video se está haciendo…');
      var imagenes = refs.slice(0, 3).map(function (x) { return { mediaType: x.mediaType, data: x.data }; });
      var s = { segundos: segundos };
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agente: 'diseno-higgsfield', accion: 'enviar', confirmar: true, extra: extra, modo: 'texto', imagenes: imagenes, cliente: o.cliente, prompt: prompt, segundos: s.segundos, formato: '9:16', resolucion: '720p', audio: true }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || !d.id) throw new Error(d.error || 'No se pudo enviar el video.'); return d.id; }); })
        .then(function (id) {
          item.videosPendientes = (item.videosPendientes || []).concat([{ id: id, fecha: new Date().toISOString(), segundos: s.segundos, prompt: prompt }]);
          o.guardar();
          enCurso.set(id, { out: out, item: item, opts: o, segundos: s.segundos, prompt: prompt });
          seguir(id, Date.now());
        })
        .catch(function (e) { out.innerHTML = '<div class="amia-est">⚠️ ' + esc(e.message) + '</div>'; if (o.enPreview) o.enPreview(false); g.__jnPensandoEn = null; robot(''); })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }
  // Al abrir un anuncio con videos pendientes se retoma la espera (no se vuelve a cobrar: es el mismo pedido).
  function reanudar(host, o) { reanudarEn(host.querySelector('.amia-out'), o); }
  function reanudarEn(out, o) {
    var lista = o.item.videosPendientes || [];
    if (!lista.length || !out) return;
    css(); out.hidden = false; if (o.enPreview) o.enPreview(true);
    lista.forEach(function (p) {
      var v = enCurso.get(p.id);
      if (v) { v.out = out; v.opts = o; v.item = o.item; return; }
      enCurso.set(p.id, { out: out, item: o.item, opts: o, segundos: p.segundos, prompt: p.prompt });
      seguir(p.id, new Date(p.fecha).getTime() || Date.now());
    });
  }

  function montar(host, o) {
    if (!host) return;
    css();
    var item = o.item, tipo = o.tipo, s = st(item, tipo), video = tipo === 'video', carr = tipo === 'carrusel';
    var segs = []; for (var n = 4; n <= 30; n++) segs.push(n);
    host.innerHTML = '<div class="amia">' +
      '<p class="amia-t">' + (video ? '🎬 Paso 2 de 2: hacer el video' : carr ? '🗂️ Paso 2 de 2: diseñar el carrusel' : '🎨 Paso 2 de 2: crear la imagen') + '</p>' +
      '<p class="amia-sub">' + (video ? 'Con el prompt de arriba. Se cobra de tus créditos del Hub de Jefes solo cuando pulses «Hacer video». Tu logo se pone al final, encima del video.' : 'Con el prompt de arriba y la identidad de tu marca. Tu logo se pone según «Agregar logotipo».') + '</p>' +
      (video
        ? '<div class="amia-fila"><label for="amia-seg-' + esc(item.id) + '"><b>Duración</b></label><select id="amia-seg-' + esc(item.id) + '" data-amia-seg>' + segs.map(function (n) { return '<option value="' + n + '"' + (n === s.segundos ? ' selected' : '') + '>' + n + ' segundos</option>'; }).join('') + '</select><span class="amia-hint">Más de 15 s necesita fotos de referencia.</span></div>'
        : carr ? '<div class="amia-fila"><b>Láminas</b> <select data-amia-lam>' + [2, 3, 4, 5, 6].map(function (n) { return '<option value="' + n + '"' + (n === s.laminas ? ' selected' : '') + '>' + n + ' láminas</option>'; }).join('') + '</select><span class="amia-hint">Vertical 4:5. Todas con el mismo estilo.</span></div>'
        : '<div class="amia-fila">' + TAMANOS.map(function (t) { return '<button type="button" class="amia-pill' + (s.tamano === t[0] ? ' on' : '') + '" data-amia-tam="' + t[0] + '">' + t[2] + '</button>'; }).join('') + '</div>') +
      '<div class="amia-fila"><b>Fotos de referencia</b> <span class="amia-hint">(opcional, hasta ' + REFS_MAX[tipo] + ': tu producto, tu lugar, tu persona)</span></div>' +
      '<div class="amia-refs" tabindex="0"></div>' +
      '<div class="amia-fila" style="margin-top:12px"><button type="button" class="amia-go" data-amia-go>' + (video ? '🎬 Hacer video con este prompt' : carr ? '🗂️ Crear carrusel' : '🎨 Crear imagen') + '</button></div>' +
      '<div class="amia-out" hidden></div></div>';
    pintarRefs(host, item, tipo);
    var refs = host.querySelector('.amia-refs');
    refs.addEventListener('dragover', function (e) { e.preventDefault(); refs.classList.add('drag'); });
    refs.addEventListener('dragleave', function () { refs.classList.remove('drag'); });
    refs.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); refs.classList.remove('drag'); agregarRefs(host, item, tipo, Array.prototype.slice.call(e.dataTransfer.files || [])); });
    refs.addEventListener('paste', function (e) {
      var fs = Array.prototype.slice.call((e.clipboardData && e.clipboardData.items) || []).filter(function (i) { return i.kind === 'file' && /^image\//.test(i.type); }).map(function (i) { return i.getAsFile(); });
      if (fs.length) { e.preventDefault(); e.stopPropagation(); agregarRefs(host, item, tipo, fs); }
    });
    host.addEventListener('click', function (e) {
      var x = e.target.closest('[data-amia-x]');
      if (x) { s.refs.splice(+x.dataset.amiaX, 1); pintarRefs(host, item, tipo); return; }
      var t = e.target.closest('[data-amia-tam]');
      if (t) { s.tamano = t.dataset.amiaTam; host.querySelectorAll('[data-amia-tam]').forEach(function (b) { b.classList.toggle('on', b === t); }); return; }
      if (e.target.closest('[data-amia-go]')) { if (video) hacerVideo(host, o); else if (carr) crearCarrusel(host, o); else crearImagen(host, o); }
    });
    var sel = host.querySelector('[data-amia-seg]');
    var lam = host.querySelector('[data-amia-lam]');
    if (lam) lam.addEventListener('change', function () { s.laminas = parseInt(lam.value, 10) || 3; });
    if (sel) sel.addEventListener('change', function () { s.segundos = parseInt(sel.value, 10) || 10; });
    if (video) reanudar(host, o);
  }

  g.AnuncioMediosIA = { capa: videoConLogo, montar: montar, video: { hacer: hacerVideoEn, reanudar: reanudarEn } };
})(window);
