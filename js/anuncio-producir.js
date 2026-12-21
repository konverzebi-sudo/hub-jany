// Imágenes y Carrusel con IA dentro de cada anuncio (Jefe de Anuncios), igual que en el Jefe de Contenido:
// tamaños, «Toma en cuenta que…», 📎 Fotos, ✨ Diseñar con IA, 📋 Hacer prompt; en carrusel primero el plan
// (qué dice cada lámina, editable) y luego las láminas; 💬 Dar retro para mejorar. Lo hecho se descarga o se
// guarda en tu Drive (Hub de Jefes / Anuncios) y queda en los archivos del anuncio.
(function (g) {
  'use strict';
  var API = '/api/consultor-financiero';
  var REFS_MAX = 6;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var robot = function (t) { var r = g.__jnPensando; if (!r) return; if (t) r.mostrar(t); else r.ocultar(); };

  function css() {
    if (document.getElementById('apr-css')) return;
    var s = document.createElement('style'); s.id = 'apr-css';
    s.textContent = [
      '.pr-box{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:10px;}',
      '.pr-prompt{border:1.5px solid #1A1A1A;background:#fff;color:#1A1A1A;border-radius:100px;padding:11px 20px;font:800 15px "Inter Tight",sans-serif;cursor:pointer;}',
      '.pr-prompt:disabled{opacity:.55;cursor:wait;}',
      '.pr-prompt-box{margin-top:4px;display:flex;flex-direction:column;gap:8px;}',
      '.pr-prompt-box[hidden]{display:none;}',
      '.pr-prompt-box textarea{width:100%;box-sizing:border-box;min-height:130px;border:1.5px solid var(--line);border-radius:14px;padding:12px 14px;font:500 14.5px Barlow,sans-serif;resize:vertical;}',
      '.pr-prompt-nota{font:600 13px Barlow,sans-serif;color:#5F5F5F;}',
      '.pr-plan{margin-top:6px;border-radius:18px;background:#FAFAFA;padding:14px;display:flex;flex-direction:column;gap:10px;}',
      '.pr-plan[hidden]{display:none;}',
      '.pr-plan-cab{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font:800 16px "Inter Tight",sans-serif;}',
      '.pr-plan-est{background:var(--accent);border-radius:100px;padding:3px 11px;font:800 12.5px "Inter Tight",sans-serif;}',
      '.pr-plan-nota{font:500 13px Barlow,sans-serif;color:#7A7A7A;}',
      '.pr-plan-sec{font:800 12px "Inter Tight",sans-serif;color:#7A7A7A;text-transform:uppercase;letter-spacing:.04em;margin-top:4px;}',
      '.pr-plan-g{display:flex;flex-direction:column;gap:2px;}',
      '.pr-plan-gb{text-align:left;border:0;background:transparent;border-radius:10px;padding:7px 10px;font:600 15px "Inter Tight",sans-serif;color:#1A1A1A;cursor:pointer;display:flex;gap:10px;align-items:flex-start;}',
      '.pr-plan-gb:hover{background:#F0F0F0;}',
      '.pr-plan-gb.on{background:var(--accent-soft);font-weight:800;}',
      '.pr-plan-ic{flex:none;width:22px;text-align:center;}',
      '.pr-plan-ls{display:flex;flex-direction:column;gap:6px;}',
      '.pr-plan-l{display:flex;gap:10px;align-items:flex-start;padding:6px 4px;}',
      '.pr-plan-l.cambio{background:var(--accent-soft);border-radius:10px;}',
      '.pr-plan-n{flex:none;width:26px;height:26px;border-radius:50%;background:#1A1A1A;color:var(--accent);display:grid;place-items:center;font:800 13px "Inter Tight",sans-serif;margin-top:5px;}',
      '.pr-plan-c{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;}',
      '.pr-plan-c input,.pr-plan-c textarea{width:100%;box-sizing:border-box;border:0;border-bottom:1.5px solid var(--line);background:transparent;padding:5px 2px;font:800 15px "Inter Tight",sans-serif;border-radius:0;}',
      '.pr-plan-c input.ap{font:500 14px Barlow,sans-serif;color:#555;}',
      '.pr-plan-c input:focus,.pr-plan-c textarea:focus{outline:none;border-bottom-color:#1A1A1A;}',
      '.pr-plan-c details summary{font:600 12.5px Barlow,sans-serif;color:#7A7A7A;cursor:pointer;}',
      '.pr-plan-c textarea{font:500 13px Barlow,sans-serif;color:#444;resize:vertical;margin-top:4px;}',
      '.pr-plan-acc{display:flex;gap:10px;flex-wrap:wrap;align-items:center;}',
      '.pr-retro{margin-top:6px;border:1.5px dashed #1A1A1A;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;background:#fff;}',
      '.pr-retro[hidden]{display:none;}',
      '.pr-retro-t{font:800 16px "Inter Tight",sans-serif;}',
      '.pr-retro textarea{width:100%;box-sizing:border-box;min-height:64px;border:1.5px solid var(--line);border-radius:12px;padding:10px 12px;font:500 15px Barlow,sans-serif;resize:vertical;}',
      '.pr-retro-acc{display:flex;gap:10px;align-items:center;flex-wrap:wrap;}',
      '.pr-formatos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}',
      '.pr-formatos[hidden]{display:none;}',
      '.pr-f{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px;min-height:96px;padding:12px 6px 10px;border:1.5px solid var(--line);border-radius:16px;background:#fff;color:#1A1A1A;cursor:pointer;transition:.15s;font:800 14px "Inter Tight",sans-serif;}',
      '.pr-f small{font:600 12px Barlow,sans-serif;color:var(--text-dim);}',
      '.pr-f:hover{border-color:#1A1A1A;}',
      '.pr-f.on{background:#0F0B16;border-color:#0F0B16;color:var(--accent);}',
      '.pr-f.on small{color:#D8D8D8;}',
      '.pr-fila{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}',
      '.pr-lam{display:inline-flex;align-items:center;border:1.5px solid var(--line);border-radius:100px;overflow:hidden;}',
      '.pr-lam[hidden],.pr-pie[hidden],.pr-err[hidden]{display:none;}',
      '.pr-lam button{border:none;background:#fff;width:34px;height:34px;font:800 18px "Inter Tight",sans-serif;cursor:pointer;}',
      '.pr-lam b{min-width:84px;text-align:center;font:700 14px Barlow,sans-serif;}',
      '.pr-ajuste{flex:1 1 220px;min-width:0;border:1.5px solid var(--line);border-radius:100px;padding:10px 16px;font:500 15px Barlow,sans-serif;}',
      '.pr-ajuste:focus{outline:none;border-color:#1A1A1A;}',
      '.pr-ref{display:inline-flex;align-items:center;gap:6px;cursor:pointer;border:1.5px dashed #BDBDBD;border-radius:100px;padding:6px 12px 6px 6px;font:700 13px Barlow,sans-serif;background:#fff;}',
      '.pr-ref img{width:28px;height:28px;border-radius:50%;object-fit:cover;}',
      '.pr-ref .pr-ref-x{border:none;background:none;cursor:pointer;font-size:13px;padding:0 0 0 2px;}',
      '.pr-ref [data-pr-ref-in]{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;}',
      '.pr-ref-foto{display:inline-flex;align-items:center;}',
      '.pr-go{border:none;background:var(--accent);color:#1A1A1A;border-radius:100px;padding:12px 26px;font:800 16px "Inter Tight",sans-serif;cursor:pointer;}',
      '.pr-go:disabled{opacity:.55;cursor:wait;}',
      '.pr-res{display:flex;gap:12px;overflow-x:auto;padding:4px 2px 6px;}',
      '.pr-res:empty{display:none;}',
      '.pr-it{flex:0 0 auto;width:170px;display:flex;flex-direction:column;gap:6px;}',
      '.pr-it.ancha{width:220px;}',
      '.pr-img{position:relative;border-radius:14px;overflow:hidden;background:#0F0B16;}',
      '.pr-img img{display:block;width:100%;height:100%;object-fit:cover;}',
      '.pr-it.pr-elegible .pr-img{cursor:pointer;outline:3px solid transparent;outline-offset:-3px;transition:outline-color .12s;}',
      '.pr-it.pr-elegible.pr-sel .pr-img{outline-color:#C9F507;box-shadow:0 0 0 2px #0F0E0C;}',
      '.pr-elegir{display:block;width:100%;box-sizing:border-box;margin-top:2px;border:2px solid #0F0E0C;background:#C9F507;color:#0F0E0C;border-radius:999px;padding:7px 10px;font:800 13px Barlow,sans-serif;cursor:pointer;text-align:center;line-height:1.2;box-shadow:0 2px 0 #8FAE00;}',
      '.pr-sel .pr-elegir{background:#0F0E0C;color:#C9F507;box-shadow:none;}',
      '.pr-chk{position:absolute;top:8px;right:8px;z-index:2;width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid #C9C9BD;display:flex;align-items:center;justify-content:center;font:800 15px sans-serif;color:transparent;pointer-events:none;}',
      '.pr-sel .pr-chk{background:#C9F507;border-color:#0F0E0C;color:#0F0E0C;}',
      '.pr-n{align-self:flex-start;background:#0F0B16;color:var(--accent);font:800 12px "Inter Tight",sans-serif;border-radius:100px;padding:3px 10px;}',
      '.pr-carga{position:absolute;inset:0;background:linear-gradient(110deg,#1A1626 30%,#2C2640 50%,#1A1626 70%);background-size:220% 100%;animation:prBrillo 1.4s linear infinite;}',
      '@keyframes prBrillo{to{background-position:-120% 0;}}',
      '.pr-carga-txt{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#C9F507;font:800 14px "Inter Tight",sans-serif;}',
      // El robot «Dame un momento…» sale dentro del cuadro, junto al círculo (no flotando abajo).
      '.pr-carga-txt .jnp.jnp-en-contenedor{position:static;transform:none;left:auto;bottom:auto;margin:0;max-width:92%;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;color:#fff;flex-direction:column;gap:4px;text-align:center;animation:none;pointer-events:none;}',
      // Sin fondo blanco: el robot va directo sobre el cuadro oscuro, con contorno blanco para que se vea.
      '.pr-carga-txt .jnp svg{width:76px;background:none;border-radius:0;padding:0;filter:drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(1.5px 1.5px 0 #fff) drop-shadow(-1.5px -1.5px 0 #fff) drop-shadow(1.5px -1.5px 0 #fff) drop-shadow(-1.5px 1.5px 0 #fff);}',
      '.pr-carga-txt .jnp .jnp-txt{display:none;}',
      '.pr-carga-txt .jnp{order:-1;} .pr-carga-txt .pr-spin{order:1;}', /* robot arriba, «Diseñando…» en medio, círculo abajo */
      '.pr-spin{width:34px;height:34px;border-radius:50%;border:4px solid rgba(201,245,7,.25);border-top-color:#C9F507;animation:prGira .8s linear infinite;}',
      '@keyframes prGira{to{transform:rotate(360deg);}}',
      '@media (prefers-reduced-motion:reduce){.pr-carga{animation:none;}}',
      '.pr-acc{display:flex;gap:10px;flex-wrap:wrap;font:700 13px Barlow,sans-serif;}',
      '.pr-acc a,.pr-acc button{border:none;background:none;color:var(--accent-text);cursor:pointer;font:inherit;padding:0;text-decoration:none;text-align:left;}',
      '.pr-err{color:#B42318;font:600 13.5px Barlow,sans-serif;}',
      '.pr-pie{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font:600 12.5px Barlow,sans-serif;color:var(--text-dim);}',
      '.pr-pie a{color:var(--accent-text);}',
      '@media (max-width:640px){.pr-formatos{grid-template-columns:repeat(2,minmax(0,1fr));}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function leerDataURL(f) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(f); }); }
  function marcoDeVideo(f) {
    return new Promise(function (ok) {
      var u = URL.createObjectURL(f), v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = u;
      var fin = function (r) { URL.revokeObjectURL(u); ok(r); };
      v.addEventListener('error', function () { fin(null); });
      v.addEventListener('loadeddata', function () { v.currentTime = Math.min(1, (v.duration || 1) / 2); });
      v.addEventListener('seeked', function () { try { var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); fin(c.toDataURL('image/jpeg', .85)); } catch (e) { fin(null); } });
    });
  }

  // o = { modo:'imagen'|'carrusel', item, cliente, guardar(), nombreBase(), agregarLink(url,nombre), pedirPrompt(texto, imagenes) → Promise<string> }
  function montar(host, o) {
    var FI = g.FormatosImagen; if (!host || !FI) return;
    css(); if (FI.estilos) FI.estilos();
    var item = o.item, carr = o.modo === 'carrusel';
    var st = { f: carr ? 'carrusel' : 'cuadrada', laminas: FI.LAMINAS.inicial, refs: [], creando: false, imgs: [], tipos: [], letras: null, plan: null, retroImgs: [], drive: null, sel: [], fmts: [], mejora: '' };
    var ORDEN = carr ? [] : ['cuadrada', 'historia'];
    host.innerHTML = '<div class="pr-box">' +
      (ORDEN.length ? '<div class="pr-formatos" role="radiogroup" aria-label="Formato de la imagen">' + ORDEN.map(function (k) {
        var f = FI.FORMATOS[k];
        return '<button type="button" class="pr-f' + (k === st.f ? ' on' : '') + '" data-pr-f="' + k + '" role="radio" aria-checked="' + (k === st.f) + '" title="' + esc(f.uso) + '">' + FI.figura(k) + '<span>' + esc(f.nombre) + '</span><small>' + f.w + '×' + f.h + '</small></button>';
      }).join('') + '</div>' : '') +
      g.PrZonas.html({ lamVisible: carr, laminas: st.laminas, min: FI.LAMINAS.min, max: FI.LAMINAS.max }) +
      '<div class="pr-prompt-box" data-pr-prompt-box' + ((item.prompt_imagen || '').trim() ? '' : ' hidden') + '>' +
        '<div class="pr-prompt-nota">Copia este prompt y úsalo en la app que prefieras (ChatGPT, Gemini, Canva, Midjourney…). También lo uso al diseñar aquí.</div>' +
        '<textarea data-pr-prompt-txt aria-label="Prompt para tu app de imágenes">' + esc(item.prompt_imagen || '') + '</textarea>' +
        '<div><button type="button" class="btn-guion" data-pr-prompt-copiar>📋 Copiar prompt</button></div>' +
      '</div>' +
      '<div class="pr-err" data-pr-err hidden></div>' +
      '<div class="pr-plan" data-pr-plan hidden></div>' +
      (carr ? '' : '<div class="pr-retro pr-mej" data-pr-mej hidden>' +
        '<div class="pr-retro-t">💬 ¿Qué mejorarías de la imagen? <span style="font-weight:500;font-size:13px;">(opcional)</span></div>' +
        '<textarea data-pr-mej-txt rows="2" placeholder="Ej.: menos texto, que se vea el producto en uso, colores más fuertes, otra escena… La nueva se suma a la anterior, no la borra." aria-label="Qué mejorarías de la imagen"></textarea>' +
        '<div class="pr-retro-acc"><button type="button" class="pr-go" data-pr-mej-go>✨ Diseñar otra</button><button type="button" class="btn-guion" data-pr-mej-no>Cancelar</button></div></div>') +
      '<div class="pr-res" data-pr-res></div>' +
      '<div class="pr-pie" data-pr-pie hidden><span data-pr-cuenta></span><span class="pr-drive" data-pr-drive></span><button type="button" class="btn-guion" data-pr-todas hidden>⬇ Descargar todas</button></div>' +
      (carr ? '<div class="pr-retro" data-pr-retro hidden>' +
        '<div class="pr-retro-t">💬 Dar retro</div>' +
        '<textarea data-pr-retro-txt rows="2" placeholder="¿Qué mejoramos? Ej.: gancho más fuerte, menos texto en la lámina 3, hazlo más concreto… (puedes subir o pegar con Ctrl+V imágenes de referencia)" aria-label="Retro para mejorar"></textarea>' +
        '<div class="pr-retro-acc"><label class="pr-ref" title="Imágenes o videos de referencia (hasta 3)"><span data-pr-retro-adj>📎 Imágenes o videos</span><input type="file" data-em="img" accept="image/png,image/jpeg,image/webp,video/*" multiple hidden data-pr-retro-file></label>' +
        '<button type="button" class="pr-go" data-pr-retro-go>✨ Mejorar</button></div></div>' : '') +
      '</div>';

    var box = host.querySelector('.pr-box');
    var $b = function (s) { return box.querySelector(s); };
    var res = $b('[data-pr-res]'), err = $b('[data-pr-err]'), go = $b('[data-pr-go]'), planBox = $b('[data-pr-plan]'), retroBox = $b('[data-pr-retro]');
    var avisar = function (t) { err.textContent = t ? '⚠️ ' + t : ''; err.hidden = !t; };
    var pintarLam = function () { g.PrZonas.lam(box, st.laminas); };
    // Los dos cuadros de material (js/pr-zonas.js): referencia y lo que sí o sí debe salir.
    var zonas = g.PrZonas.enlazar(box, { FI: FI, avisar: avisar, alCambiarLaminas: function (n) { st.laminas = n; } });
    var refsPara = function (extra) { return g.PrZonas.cuerpo(zonas, extra); };
    var promptTxt = function () { return ($b('[data-pr-prompt-txt]').value || '').trim(); };
    var contexto = function () { return [item.hook, item.copy_publicacion, item.visual_sugerido].map(function (x) { return (x || '').trim(); }).filter(Boolean).join('\n\n').slice(0, 2500); };
    var titulo = function () { return (item.titulo || item.hook || '').trim(); };
    var postInfo = function () { return { titulo: titulo(), productoId: item.producto_id || '', formato: item.formato || '', contexto: contexto() }; };
    var hayInfo = function () { return !!(titulo() || contexto() || $b('[data-pr-ajuste]').value.trim() || g.PrZonas.hay(zonas) || promptTxt()); };
    var nombreArchivo = function (i) { return (o.nombreBase() || 'anuncio') + (st.imgs.length > 1 ? '-' + (i + 1) : '') + '.png'; };

    var pintarRes = function (total, estado) {
      res.innerHTML = Array.from({ length: total }, function (_, i) {
        var f = FI.FORMATOS[(!carr && st.fmts[i]) || st.f];
        var u = st.imgs[i], fallo = estado[i] === 'error', elegible = !carr && u, marcada = elegible && st.sel.indexOf(i) >= 0;
        return '<div class="pr-it' + (f.w > f.h ? ' ancha' : '') + (elegible ? ' pr-elegible' : '') + (marcada ? ' pr-sel' : '') + '"' + (elegible ? ' data-pr-pick="' + i + '" role="button" tabindex="0" aria-pressed="' + marcada + '" title="Toca para elegir esta imagen"' : '') + '><div class="pr-img" style="aspect-ratio:' + f.w + '/' + f.h + '">' +
          (elegible ? '<span class="pr-chk" aria-hidden="true">✓</span>' : '') +
          (u ? '<img src="' + u + '" alt="Imagen ' + (i + 1) + '">' : fallo ? '' : '<div class="pr-carga"><span class="pr-carga-txt"><i class="pr-spin"></i>Diseñando…</span></div>') + '</div>' +
          (total > 1 ? '<span class="pr-n">' + (carr ? (i + 1) + '/' + total + (st.tipos[i] ? ' · ' + esc(st.tipos[i]) : '') : 'Opción ' + (i + 1) + (marcada ? ' · elegida' : '')) + '</span>' : '') +
          (u ? '<div class="pr-acc">' + (carr && total > 1 && !st.creando ? '<button type="button" data-pr-rehacer="' + i + '">↻ Rehacer esta</button>' : '') + '<a href="' + u + '" download="' + esc(nombreArchivo(i)) + '">⬇ Descargar</a></div>' + (elegible ? '<button type="button" class="pr-elegir" aria-pressed="' + marcada + '">' + (marcada ? '✓ Elegida para esta publicación' : 'Elegir para esta publicación') + '</button>' : '') : fallo ? '<div class="pr-err">No salió, intenta de nuevo.</div>' : '') + '</div>';
      }).join('');
    };

    var pedir = function (extra) {
      var body = Object.assign({
        agente: 'diseno-imagen', cliente: o.cliente, marca: g.MarcaLogo ? g.MarcaLogo.payload(o.cliente) : undefined,
        tamano: FI.FORMATOS[st.f].tamano, forma: carr ? FI.FORMATOS.carrusel.tamano : undefined,
        prompt: [$b('[data-pr-ajuste]').value.trim(), promptTxt() ? 'Idea visual: ' + promptTxt() : ''].filter(Boolean).join('\n\n'),
        post: postInfo()
      }, refsPara(extra), st.letras ? { letras: { mediaType: st.letras.mediaType, data: st.letras.data } } : {},
      (st.drive && st.drive.estilo && st.drive.estilo.length) ? { banco: st.drive.estilo } : {},
      extra || {});
      if (st.mejora) body.prompt = [body.prompt, 'MEJORAS QUE PIDE LA PERSONA sobre la versión anterior (aplícalas; genera una versión nueva y distinta): ' + st.mejora].filter(Boolean).join('\n\n');
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          var d = x.d;
          if (!x.ok || !d || !d.image) { var m = (d && d.error) || 'No se pudo crear la imagen.'; throw new Error(/OPENAI_API_KEY/i.test(m) ? 'La creación de imágenes todavía no está activada en este hub.' : m); }
          if (typeof d.usadasHoy === 'number') $b('[data-pr-cuenta]').textContent = d.usadasHoy + ' de ' + (d.limiteDiario || 15) + ' imágenes de hoy';
          if (extra && extra.lamina) st.tipos[extra.lamina.n - 1] = d.laminaTipo || '';
          return FI.ajustar(d.image, st.f);
        });
    };

    // ---- Plan del carrusel: primero qué dice cada lámina (texto, editable), luego las láminas ----
    var ICO = { curiosidad: '💡', contrario: '⚡', 'número': '🔢', numero: '🔢', historia: '📖' };
    var pintarPlan = function () {
      var p = st.plan; if (!p) { planBox.hidden = true; planBox.innerHTML = ''; return; }
      var cambios = new Set(p.cambios || []);
      planBox.innerHTML = '<div class="pr-plan-cab">🎬 Plan del carrusel <span class="pr-plan-est">' + esc(p.estructura || '') + '</span></div>' +
        ((p.ganchos && p.ganchos.length) ? '<div class="pr-plan-sec">Gancho de la portada</div><div class="pr-plan-g">' + p.ganchos.map(function (gch, i) { return '<button type="button" class="pr-plan-gb' + (gch.elegido ? ' on' : '') + '" data-pl-g="' + i + '"><span class="pr-plan-ic">' + (ICO[(gch.formula || '').toLowerCase()] || '✨') + '</span><span>' + esc(gch.texto) + '</span></button>'; }).join('') + '</div>' : '') +
        '<div class="pr-plan-sec">Qué dice cada lámina</div>' +
        '<div class="pr-plan-ls">' + p.laminas.map(function (l, i) {
          return '<div class="pr-plan-l' + (cambios.has(l.n) ? ' cambio' : '') + '"><span class="pr-plan-n">' + l.n + '</span><div class="pr-plan-c">' +
            '<input type="text" data-pl-t="' + i + '" value="' + esc(l.titular) + '" maxlength="90" aria-label="Titular de la lámina ' + l.n + '">' +
            '<input type="text" class="ap" data-pl-a="' + i + '" value="' + esc(l.apoyo) + '" maxlength="160" placeholder="Línea de apoyo (opcional)" aria-label="Apoyo de la lámina ' + l.n + '">' +
            '<details><summary>Idea visual</summary><textarea data-pl-v="' + i + '" rows="2" aria-label="Idea visual de la lámina ' + l.n + '">' + esc(l.visual) + '</textarea></details></div></div>';
        }).join('') + '</div>' +
        '<div class="pr-plan-acc"><button type="button" class="pr-go" data-pl-ok>✅ Diseñar las ' + p.laminas.length + ' láminas</button><span class="pr-plan-nota">Aún no se gasta ninguna imagen.</span></div>';
      planBox.hidden = false;
    };
    planBox.addEventListener('input', function (e) {
      var t = e.target, p = st.plan; if (!p) return;
      var i = [t.dataset.plT, t.dataset.plA, t.dataset.plV].find(function (v) { return v !== undefined; });
      if (i === undefined) return;
      var l = p.laminas[+i]; if (!l) return;
      if (t.dataset.plT !== undefined) l.titular = t.value; else if (t.dataset.plA !== undefined) l.apoyo = t.value; else l.visual = t.value;
    });
    planBox.addEventListener('click', function (e) {
      var gb = e.target.closest('[data-pl-g]');
      if (gb && st.plan) { var k = +gb.dataset.plG; st.plan.ganchos.forEach(function (x, j) { x.elegido = j === k; }); st.plan.laminas[0].titular = st.plan.ganchos[k].texto; pintarPlan(); return; }
      if (e.target.closest('[data-pl-ok]')) disenar();
    });
    var armarPlan = function (retro) {
      if (st.creando) return Promise.resolve();
      if (!hayInfo()) { avisar('Escribe el copy o la idea del anuncio (o un ajuste) para que sepa qué diseñar.'); return Promise.resolve(); }
      st.creando = true; go.disabled = true; go.textContent = 'Armando el plan…'; avisar(''); robot('Armando el plan del carrusel…');
      var rb = $b('[data-pr-retro-go]'); if (rb) { rb.disabled = true; rb.textContent = 'Mejorando…'; }
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({
        agente: 'diseno-plan', cliente: o.cliente, laminas: st.laminas, post: postInfo(),
        ajuste: [$b('[data-pr-ajuste]').value.trim(), promptTxt() ? 'Idea visual: ' + promptTxt() : ''].filter(Boolean).join('\n\n'),
        producto_id: item.producto_id || undefined
      }, retro && st.plan ? { retro: retro, planAnterior: st.plan, imagenes: st.retroImgs.map(function (x) { return { mediaType: x.mediaType, data: x.data }; }) } : {})) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { if (!r.ok || !d || !d.plan) throw new Error((d && d.error) || 'No pude armar el plan.'); return d.plan; }); })
        .then(function (plan) { st.plan = plan; if (retroBox) retroBox.hidden = false; pintarPlan(); planBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); })
        .catch(function (er) { avisar(er.message); })
        .then(function () {
          st.creando = false; go.disabled = false; go.textContent = st.plan ? '↻ Nuevo plan' : '✨ Diseñar con IA'; robot('');
          if (rb) { rb.disabled = false; rb.textContent = '✨ Mejorar'; }
        });
    };
    var planParaImagen = function () { return st.plan && carr ? { laminas: st.plan.laminas.map(function (l) { return { n: l.n, tipo: l.tipo, titular: l.titular, apoyo: l.apoyo, visual: l.visual }; }) } : undefined; };

    // ---- Guardar en Drive (Hub de Jefes / Anuncios) y en los archivos del anuncio ----
    var pintarDrive = function () {
      var aviso = $b('[data-pr-drive]'), nube = g.JHNube;
      if (!nube) { aviso.textContent = ''; return; }
      aviso.innerHTML = '☁️ <button type="button" class="btn-guion" data-pr-drive-ir>Guardar en mi Drive y usar en el anuncio</button>';
      aviso.querySelector('[data-pr-drive-ir]').addEventListener('click', subirDrive);
    };
    // Al elegir una imagen («Elegir para esta publicación») se guarda sola en Drive y entra al Material del anuncio
    // (arriba, lo que se va a publicar). Si se quita la elección, sale del Material. Cada imagen se sube una sola vez.
    st.links = st.links || {};
    var elegirParaMaterial = function (k, puesta) {
      var nube = g.JHNube, aviso = $b('[data-pr-drive]');
      if (!puesta) { if (st.links[k] && o.quitarLink) o.quitarLink(st.links[k]); return; }
      if (st.links[k]) { o.agregarLink(st.links[k], 'Imagen IA'); return; }
      if (!nube || !st.imgs[k]) return;
      aviso.textContent = '⏳ Guardando…';
      Promise.resolve(nube.conectadoAhora() ? null : nube.conectar()).then(function () { return fetch(st.imgs[k]); })
        .then(function (r) { return r.blob(); }).then(function (b) {
          var nom = nombreArchivo(k);
          return nube.subir(new File([b], nom, { type: b.type || 'image/png' }), nom, nube.CARPETAS.campana);
        }).then(function (r) {
          st.links[k] = 'https://drive.google.com/file/d/' + r.id + '/view';
          aviso.textContent = '';
          if (st.sel.indexOf(k) >= 0) o.agregarLink(st.links[k], 'Imagen IA');
        }).catch(function (e) {
          aviso.innerHTML = '⚠️ No se pudo guardar en Drive (' + esc(e && e.message || 'error') + '). Quita y vuelve a elegir la imagen para intentar otra vez.';
        });
    };
    var subirDrive = function () {
      var aviso = $b('[data-pr-drive]'), nube = g.JHNube;
      // En imagen sola se guardan las que elegiste (si no elegiste, la última); en carrusel, todas las láminas.
      var idxs = carr ? [] : (st.sel.length ? st.sel.slice().sort(function (a, b) { return a - b; }) : [st.imgs.length - 1]);
      var ok = carr ? st.imgs.filter(Boolean) : idxs.map(function (k) { return st.imgs[k]; }).filter(Boolean);
      if (!nube || !ok.length) return;
      aviso.textContent = '⏳ Guardando en tu Drive…';
      var i = 0, primero = '';
      var una = function () {
        if (i >= ok.length) return Promise.resolve();
        var n = i++;
        if (!carr && st.links[idxs[n]]) { if (!primero) primero = st.links[idxs[n]]; return una(); } // ya está en el Material
        return fetch(ok[n]).then(function (r) { return r.blob(); }).then(function (b) {
          var nom = nombreArchivo(n);
          return nube.subir(new File([b], nom, { type: b.type || 'image/png' }), nom, nube.CARPETAS.campana);
        }).then(function (r) {
          var link = 'https://drive.google.com/file/d/' + r.id + '/view';
          if (!primero) primero = link;
          if (!carr) st.links[idxs[n]] = link;
          o.agregarLink(link, (carr ? 'Carrusel ' + (n + 1) : 'Imagen IA'));
        }).then(una);
      };
      Promise.resolve(nube.conectadoAhora() ? null : nube.conectar()).then(una)
        .then(function () { aviso.innerHTML = '✅ Guardado en tu Drive y en los archivos del anuncio · <a href="' + esc(primero) + '" target="_blank" rel="noopener">abrir ↗</a>'; setTimeout(function () { if (aviso.textContent.indexOf('✅') === 0) aviso.textContent = ''; }, 5000); })
        .catch(function (e) { aviso.innerHTML = '⚠️ No se pudo guardar en Drive (' + esc(e && e.message || 'error') + '). <button type="button" class="btn-guion" data-pr-drive-ir>Intentar otra vez</button>'; aviso.querySelector('[data-pr-drive-ir]').addEventListener('click', subirDrive); });
    };

    var disenar = function (mejora) {
      if (st.creando) return;
      if (!hayInfo()) { avisar('Escribe el copy o la idea del anuncio (o un ajuste) para que sepa qué diseñar.'); return; }
      var driveP = g.JHNube && g.JHNube.referenciasParaImagen ? g.JHNube.referenciasParaImagen().catch(function () { return null; }) : Promise.resolve(null);
      st.creando = true; go.disabled = true; go.textContent = 'Diseñando…'; avisar('');
      // Imagen sola: cada «Diseñar otra» SUMA una opción (no borra las anteriores); carrusel: se rehace completo.
      var nuevo = (!carr && st.imgs.some(Boolean)) ? st.imgs.length : 0;
      st.mejora = typeof mejora === 'string' ? mejora.trim() : '';
      var total = carr ? (st.plan ? st.plan.laminas.length : st.laminas) : nuevo + 1, estado = [];
      if (!carr) st.fmts[nuevo] = st.f;
      // El robot va dentro del primer cuadro «Diseñando…» (junto al círculo); si se vuelve a dibujar, se vuelve a poner ahí.
      var robotEnCuadro = function () {
        var c = res.querySelector('.pr-carga-txt'); g.__jnPensandoEn = c || null;
        if (c && st.creando) robot('Diseñando tu ' + (carr ? 'carrusel' : 'imagen') + '…');
      };
      if (!nuevo) { st.imgs = []; st.tipos = []; st.sel = []; st.links = {}; st.fmts = [st.f]; }
      pintarRes(total, estado); robotEnCuadro();
      $b('[data-pr-pie]').hidden = false; $b('[data-pr-todas]').hidden = true; $b('[data-pr-drive]').textContent = '';
      Promise.all([FI.muestraLetras ? FI.muestraLetras(o.cliente).catch(function () { return null; }) : null, driveP])
        .then(function (x) { st.letras = x[0]; st.drive = x[1]; return pedir(total > 1 ? { lamina: { n: 1, total: total }, plan: planParaImagen() } : null); })
        .then(function (u) {
          st.imgs[nuevo] = u; pintarRes(total, estado); robotEnCuadro();
          if (!carr) return;
          // Las demás láminas salen juntas, con la portada como guía de estilo para que combinen.
          return FI.chica(st.imgs[0], 768).then(function (guia) {
            return Promise.all(Array.from({ length: total - 1 }, function (_, k) { return k + 2; }).map(function (n) {
              return pedir({ lamina: { n: n, total: total }, plan: planParaImagen(), estilo: guia ? { mediaType: guia.mediaType, data: guia.data } : undefined })
                .then(function (u2) { st.imgs[n - 1] = u2; }, function (e) { estado[n - 1] = 'error'; avisar(e.message); })
                .then(function () { pintarRes(total, estado); robotEnCuadro(); });
            }));
          });
        })
        .catch(function (e) { avisar(e.message); if (!nuevo) { estado[0] = 'error'; res.innerHTML = ''; } })
        .then(function () {
          st.creando = false; st.mejora = ''; go.disabled = false; g.__jnPensandoEn = null; robot('');
          go.textContent = carr ? '↻ Nuevo plan' : '↻ Diseñar otra';
          pintarRes((!carr && nuevo && !st.imgs[nuevo]) ? nuevo : total, estado);
          var hechas = st.imgs.filter(Boolean).length;
          $b('[data-pr-todas]').hidden = hechas < 2;
          if (hechas) pintarDrive();
        });
    };
    var rehacerUna = function (i) {
      if (st.creando || !st.imgs[0]) return;
      var total = st.plan ? st.plan.laminas.length : st.imgs.length; st.creando = true; avisar('');
      var guardada = st.imgs[i]; st.imgs[i] = null; var estado = []; pintarRes(total, estado);
      var extra = { lamina: { n: i + 1, total: total }, plan: planParaImagen() };
      (i > 0 ? FI.chica(st.imgs[0], 768) : Promise.resolve(null)).then(function (guia) {
        if (guia) extra.estilo = { mediaType: guia.mediaType, data: guia.data };
        return pedir(extra);
      }).then(function (u) { st.imgs[i] = u; }, function (e) { st.imgs[i] = guardada; avisar(e.message); })
        .then(function () { st.creando = false; pintarRes(total, estado); pintarDrive(); });
    };
    var mejBox = $b('[data-pr-mej]');
    var producir = function () {
      if (carr) { armarPlan(); return; }
      // Ya hay una imagen: antes de diseñar otra, se pregunta qué mejorarías (opcional). La nueva se suma, no reemplaza.
      if (st.imgs.some(Boolean) && !st.creando && mejBox) { mejBox.hidden = false; var t = $b('[data-pr-mej-txt]'); t.focus(); mejBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      disenar();
    };

    // Hacer prompt: el Jefe arma el texto (sin crear imagen) para pegarlo en cualquier app; queda guardado en el anuncio.
    var hacerPrompt = function () {
      var btn = $b('[data-pr-prompt]'), caja = $b('[data-pr-prompt-box]'), txt = $b('[data-pr-prompt-txt]');
      if (!hayInfo()) { avisar('Escribe el copy o la idea del anuncio (o un ajuste) para que sepa qué diseñar.'); return; }
      var f = FI.FORMATOS[st.f];
      var formato = carr ? 'Carrusel de ' + st.laminas + ' láminas, ' + f.w + '×' + f.h + ' px (' + f.ratio + '). Escribe el prompt de la portada y la idea visual de cada lámina para que combinen.' : 'Imagen ' + f.nombre.toLowerCase() + ', ' + f.w + '×' + f.h + ' px (' + f.ratio + ').';
      btn.disabled = true; btn.textContent = 'Armando…'; avisar(''); robot('Armando tu prompt…');
      Promise.resolve(o.pedirPrompt([formato, $b('[data-pr-ajuste]').value.trim()].filter(Boolean).join('\n'), g.PrZonas.todas(zonas, 4)))
        .then(function (p) { txt.value = p || ''; caja.hidden = false; item.prompt_imagen = p || ''; o.guardar(); })
        .catch(function (e) { avisar(e.message || 'No se pudo armar el prompt.'); })
        .then(function () { btn.disabled = false; btn.textContent = '📋 Hacer prompt'; robot(''); });
    };

    box.addEventListener('click', function (e) {
      var fb = e.target.closest('[data-pr-f]');
      if (fb) { st.f = fb.dataset.prF; box.querySelectorAll('[data-pr-f]').forEach(function (b) { var on = b === fb; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); return; }
      if (e.target.closest('[data-pr-menos]')) { st.laminas = Math.max(FI.LAMINAS.min, st.laminas - 1); pintarLam(); return; }
      if (e.target.closest('[data-pr-mas]')) { st.laminas = Math.min(FI.LAMINAS.tope || FI.LAMINAS.max, st.laminas + 1); pintarLam(); return; }
      if (e.target.closest('[data-pr-go]')) { producir(); return; }
      if (e.target.closest('[data-pr-mej-no]')) { mejBox.hidden = true; return; }
      if (e.target.closest('[data-pr-mej-go]')) { var tx = $b('[data-pr-mej-txt]'); var m = tx.value.trim(); tx.value = ''; mejBox.hidden = true; disenar(m); return; }
      var pk = e.target.closest('[data-pr-pick]');
      if (pk && !e.target.closest('a')) {
        var k = +pk.dataset.prPick, ix = st.sel.indexOf(k);
        if (ix >= 0) st.sel.splice(ix, 1); else st.sel.push(k);
        pintarRes(st.imgs.length, []);
        elegirParaMaterial(k, ix < 0); return;
      }
      if (e.target.closest('[data-pr-prompt]')) { hacerPrompt(); return; }
      if (e.target.closest('[data-pr-todas]')) { st.imgs.filter(Boolean).forEach(function (u, i) { var a = document.createElement('a'); a.href = u; a.download = nombreArchivo(i); a.click(); }); return; }
      var rh = e.target.closest('[data-pr-rehacer]');
      if (rh) rehacerUna(+rh.dataset.prRehacer);
    });
    res.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var pk = e.target.closest && e.target.closest('[data-pr-pick]'); if (pk) { e.preventDefault(); pk.click(); } });
    $b('[data-pr-ajuste]').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); producir(); } });
    $b('[data-pr-prompt-txt]').addEventListener('input', function (e) { item.prompt_imagen = e.target.value; o.guardar(); });
    $b('[data-pr-prompt-copiar]').addEventListener('click', function (e) {
      var b = e.currentTarget, antes = b.textContent, t = promptTxt(); if (!t) return;
      navigator.clipboard.writeText(t).then(function () { b.textContent = '✅ Copiado'; setTimeout(function () { b.textContent = antes; }, 1500); });
    });
    if (retroBox) {
      var leerRetro = function (fs) {
        return fs.reduce(function (p, f) {
          return p.then(function () {
            if (st.retroImgs.length >= 3) return;
            var du = /^video\//.test(f.type) ? marcoDeVideo(f) : (/^image\/(png|jpeg|webp)$/.test(f.type) ? leerDataURL(f) : Promise.resolve(null));
            return du.then(function (u) { return u ? FI.chica(u, 1024) : null; }).then(function (x) { if (x) st.retroImgs.push(x); });
          });
        }, Promise.resolve()).then(function () {
          $b('[data-pr-retro-adj]').textContent = st.retroImgs.length ? '📎 ' + st.retroImgs.length + ' referencia' + (st.retroImgs.length > 1 ? 's' : '') : '📎 Imágenes o videos';
        });
      };
      $b('[data-pr-retro-file]').addEventListener('change', function (e) { var fs = Array.prototype.slice.call(e.target.files || []).slice(0, 3); e.target.value = ''; st.retroImgs = []; leerRetro(fs); });
      $b('[data-pr-retro-txt]').addEventListener('paste', function (e) {
        var fs = []; var its = (e.clipboardData && e.clipboardData.items) || [];
        for (var i = 0; i < its.length; i++) { if (its[i].kind === 'file' && /^image\/(png|jpeg|webp)$/.test(its[i].type)) { var f = its[i].getAsFile(); if (f) fs.push(f); } }
        if (!fs.length) return; e.preventDefault(); leerRetro(fs);
      });
      $b('[data-pr-retro-go]').addEventListener('click', function () {
        var t = $b('[data-pr-retro-txt]').value.trim();
        if (!t && !st.retroImgs.length) { avisar('Cuéntame qué mejoramos o sube una referencia.'); return; }
        if (!st.plan) { avisar('Primero arma el plan del carrusel.'); return; }
        armarPlan(t || 'Mejora el carrusel tomando en cuenta las referencias adjuntas.').then(function () {
          if (!err.hidden) return;
          $b('[data-pr-retro-txt]').value = ''; st.retroImgs = []; $b('[data-pr-retro-adj]').textContent = '📎 Imágenes o videos';
        });
      });
    }
    pintarLam();
  }

  g.AnuncioProducir = { montar: montar };
})(window);
