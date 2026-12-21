/* Barra lateral para cambiar de Jefe -- se carga en todas las paginas de Jefe.
   - Escondible: expandida (icono + nombre) o colapsada (solo iconos). La eleccion se recuerda.
   - Multi-tenant: el prefijo (/rancho-seco, /rim, /optica-one) se toma de la URL, igual que el hub.
   - En celular se vuelve un cajon que se abre con un boton flotante. */
(function () {
  'use strict';
  if (window.__jefesNav) return;
  window.__jefesNav = true;

  // Botones iguales en todo el hub (redonditos con sombrita; los de IA en lima con el robotcito y «con IA»).
  if (!document.querySelector('script[src^="/js/botones-jefe.js"]')) {
    var bj = document.createElement('script'); bj.src = '/js/botones-jefe.js'; bj.defer = true; document.head.appendChild(bj);
  }

  var SLUG = /^[a-z0-9][a-z0-9-]{1,39}$/;
  var seg = location.pathname.split('/').filter(Boolean);
  var tenant = seg.length >= 2 && SLUG.test(seg[0]) ? seg[0] : '';
  if (!tenant) {
    // Vista previa estatica (sin rewrites de Vercel): el nombre del archivo ya dice el hub.
    var m = location.pathname.match(/-(rancho-seco|rim|optica-one)\.html$/);
    if (m) tenant = m[1];
  }
  var prefix = tenant ? '/' + tenant : '';

  // slug = ultimo tramo de la URL; files = archivo real por si se abre sin rewrites.
  var JEFES = [
    { slug: 'jefe-366',              files: ['consultor-366.html'],            icono: 'jefe-366-logo-negro', iconoOscuro: 'jefe-366-logo-blanco', nombre: 'Jefe 366' },
    { slug: 'jefe-anuncios',         files: ['jefe-anuncios.html'],            icono: 'jefe-anuncios-logo-negro', iconoOscuro: 'jefe-anuncios-logo-blanco', nombre: 'Jefe de Anuncios' },
    { slug: 'jefe-contenido',        files: ['jefe-contenido-v2.html'],        icono: 'jefe-contenido-logo-negro', iconoOscuro: 'jefe-contenido-logo-blanco', nombre: 'Jefe de Contenido' },
    { slug: 'jefe-produccion-video', files: ['consultor-produccion-video.html'], icono: 'jefe-produccion-video-logo-negro', iconoOscuro: 'jefe-produccion-video-logo-blanco', nombre: 'Jefe de Diseño con IA' },
    { slug: 'jefe-whatsapp',         files: ['jefe-conversion-ventas.html', 'jefe-conversion-ventas-rancho-seco.html'], icono: 'jefe-whatsapp-logo-negro', iconoOscuro: 'jefe-whatsapp-logo-blanco', nombre: 'Jefe de WhatsApp y Ventas' },
    { slug: 'jefe-financiero',       files: ['consultor-financiero.html'],     icono: 'jefe-finanzas-logo-negro', iconoOscuro: 'jefe-finanzas-logo-blanco', nombre: 'Jefe de Finanzas' },
    { slug: 'jefe-radar',            files: ['consultor-radar-mercado.html'],  icono: 'jefe-faro-logo-negro', iconoOscuro: 'jefe-faro-logo-blanco', nombre: 'Jefe del Faro' },
    { slug: 'jefe-cierre',           files: ['consultor-cierre.html', 'consultor-optimizacion.html'], icono: 'jefe-resultados-logo-negro', iconoOscuro: 'jefe-resultados-logo-blanco', nombre: 'Jefe de Resultados' },
    { slug: 'jefe-temporada',        files: ['jefe-temporada.html'],           icono: 'jefe-temporada-logo-negro', iconoOscuro: 'jefe-temporada-logo-blanco', nombre: 'Jefe de Temporada' },
    { slug: 'jefe-agenda',           files: ['consultor-agenda.html'],         icono: 'jefe-agenda-logo-negro', iconoOscuro: 'jefe-agenda-logo-blanco', nombre: 'Jefe de Agenda' },
    { slug: 'herramientas',         files: ['jefe-herramientas.html'],        icono: 'jefe-herramientas-logo-negro', iconoOscuro: 'jefe-herramientas-logo-blanco', nombre: 'Jefe de Herramientas' }
  ];
  // Prospeccion solo existe en la plataforma principal.
  if (!tenant) {
    JEFES.push({ slug: 'jefe-prospeccion', files: ['jefe-prospeccion.html'], icono: 'jefe-prospeccion-logo-negro', iconoOscuro: 'jefe-prospeccion-logo-blanco', nombre: 'Jefe de Prospección' });
  }

  var last = seg.length ? seg[seg.length - 1] : '';
  var file = last.indexOf('.html') > 0 ? last : '';
  function esActivo(j) {
    if (j.slug === last) return true;
    if (j.slug === 'jefe-prospeccion' && last === 'prospeccion') return true;
    return !!file && j.files.indexOf(file) >= 0;
  }

  var STORE_KEY = 'jefes-nav:colapsada';
  function leer() { try { return localStorage.getItem(STORE_KEY) === '1'; } catch (e) { return false; } }
  function guardar(v) { try { localStorage.setItem(STORE_KEY, v ? '1' : '0'); } catch (e) {} }

  var css = [
    ':root{--jn-w:248px;--jn-w-min:64px;--jn-top:70px}',
    '.jn{position:fixed;left:0;top:var(--jn-top);bottom:0;width:var(--jn-w);z-index:55;display:flex;flex-direction:column;',
    'background:var(--surface,#181120);border-right:1px solid var(--line,#332A3D);font-family:Barlow,system-ui,sans-serif;',
    '}',
    '.jn-list{flex:1;overflow-y:auto;overflow-x:hidden;padding:10px 8px;display:flex;flex-direction:column;gap:2px;scrollbar-width:thin}',
    '.jn-sep{height:1px;background:var(--line,#332A3D);margin:6px 6px}',
    '.jn-spacer{flex:1;min-height:18px}',
    '.jn-sec{padding:6px 12px 3px;font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--text-dim,#B6A9C7);opacity:.7;white-space:nowrap}',
    '.jn-min .jn-sec{display:none}',
    '.jn-item{position:relative;display:flex;align-items:center;gap:12px;height:42px;padding:0 8px;border-radius:10px;',
    'color:var(--text-dim,#B6A9C7);text-decoration:none;font-size:15px;font-weight:500;white-space:nowrap;border:1px solid transparent}',
    '.jn-item:hover{background:rgba(255,255,255,.05);color:var(--text,#F3EEF9)}',
    '.jn-item.is-active{background:rgba(184,247,37,.1);border-color:rgba(184,247,37,.35);color:var(--text,#F3EEF9)}',
    '.jn-home{height:38px;padding:0 12px;font-weight:700;font-size:13.5px;letter-spacing:.06em}',
    '.jn-min .jn-home{display:none}',
    // Ordenar Jefes: se deja presionado un Jefe y se desliza hacia arriba o abajo.
    '.jn-jefes .jn-item{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:pan-y}',
    '.jn-jefes .jn-item img{-webkit-user-drag:none;pointer-events:none}',
    '.jn-jefes .jn-item.jn-arrastrando{background:rgba(184,247,37,.2);border-color:#B8F725;box-shadow:0 8px 22px rgba(0,0,0,.18);cursor:grabbing;position:relative;z-index:2}',
    '.jn-jefes.jn-ordenando{cursor:grabbing}',
    '.jn-orden-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;background:#1A1A1A;color:#fff;padding:9px 14px;border-radius:10px;font:600 13px Barlow,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);animation:jnEntra .2s cubic-bezier(.23,1,.32,1)}',
    '@keyframes jnEntra{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}',
    '.jn-ico{flex:none;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:20px;line-height:1}',
    '.jn-ico img{width:28px;height:28px;border-radius:8px;object-fit:contain;display:block}',
    '.jn-ico img[src*="jefe-366-logo"]{width:auto;height:26px;max-width:28px;border-radius:0}',
    '.jn-ico img[src*="jefe-produccion-video-logo"],.jn-ico img[src*="jefe-whatsapp-logo"],.jn-ico img[src*="jefe-finanzas-logo"],.jn-ico img[src*="jefe-faro-logo"]{width:30px;height:auto;max-height:28px;border-radius:0;margin:0 -1px}',
    '.jn-ico img[src*="jefe-herramientas-logo"],.jn-ico img[src*="jefe-prospeccion-logo"]{width:auto;height:28px;max-width:30px;border-radius:0}',
    '.jn-txt{overflow:hidden;text-overflow:ellipsis}',
    '.jn-foot{border-top:1px solid var(--line,#332A3D);padding:8px;display:flex;align-items:center;gap:6px}',
    '.jn-foot .jn-toggle{flex:1;min-width:0;width:auto}',
    '.jn-pie-btn{flex:none;width:36px;height:36px;border-radius:50%;border:2px solid #B8F725;background:#B8F725;color:#0F0B16;display:flex;align-items:center;justify-content:center;font:800 16px Barlow,system-ui,sans-serif;text-decoration:none;cursor:pointer;padding:0}',
    '.jn-pie-btn[hidden]{display:none}',
    '.jn-pie-ayuda{position:relative;overflow:hidden}',
    '.jn-pie-ayuda.jn-off{background:transparent;color:rgba(243,238,249,.5);border-color:rgba(243,238,249,.5)}',
    '.jn-pie-ayuda.jn-off::after{content:"";position:absolute;left:-10%;top:50%;width:120%;height:2px;margin-top:-1px;background:rgba(243,238,249,.7);transform:rotate(-45deg)}',
    '.jn-pie-adn{background:transparent;color:inherit;border-color:var(--line,#332A3D);font-size:16px}',
    '.jn-min .jn-foot{flex-direction:column;align-items:stretch}',
    '.jn-min .jn-pie-btn{align-self:center}',
    '.jn-toggle{display:flex;align-items:center;gap:12px;width:100%;height:40px;padding:0 8px;border:0;border-radius:10px;cursor:pointer;',
    'background:transparent;color:var(--text-dim,#B6A9C7);font:500 14px Barlow,system-ui,sans-serif;white-space:nowrap}',
    '.jn-toggle:hover{background:rgba(255,255,255,.05);color:var(--text,#F3EEF9)}',
    '.jn-toggle svg{flex:none;width:28px;height:20px;transition:transform .18s ease}',
    'body.jn-on{padding-left:var(--jn-w)}',
    'body.jn-anim,body.jn-anim .jn{transition:padding-left .18s ease,width .18s ease,transform .2s ease}',
    'body.jn-on.jn-min{--jn-w:var(--jn-w-min)}',
    '.jn-min .jn{width:var(--jn-w-min)}',
    '.jn-min .jn-txt,.jn-min .jn-toggle span{display:none}',
    '.jn-min .jn-toggle svg{transform:rotate(180deg)}',
    '.jn-min .jn-item:hover::after{content:attr(data-tip);position:fixed;top:calc(var(--jn-tip-top,0px) + 9px);left:calc(var(--jn-w-min) + 8px);padding:6px 10px;border-radius:8px;',
    'background:#000;color:#fff;font-size:12px;white-space:nowrap;pointer-events:none;z-index:99}',
    // Redes del negocio: fila de iconos al final de la lista (mismos datos que el ADN, seccion Redes).
    '.jn-redes{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:8px 4px 4px}',
    '.jn-red{flex:none;width:30px;height:30px;box-sizing:border-box;border-radius:50%;border:2px solid currentColor;display:flex;align-items:center;justify-content:center;',
    'color:var(--text,#F3EEF9);text-decoration:none;transition:transform .16s cubic-bezier(.23,1,.32,1),color .16s}',
    '@media (hover:hover){.jn-red:hover{transform:translateY(-2px);color:#B8F725}}',
    '.jn-red:active{transform:scale(.94)}',
    '.jn-red svg{width:15px;height:15px}',
    '.jn-red-add{border-color:#B8F725;background:#B8F725;color:#0F0B16;cursor:pointer;padding:0}',
    '.jn-red-add:hover{color:#0F0B16}',
    'button.jn-red{background:transparent;cursor:pointer;padding:0}',
    '.jn-red-off{opacity:.38;border-style:dashed}',
    '.jn-red-off:hover{opacity:1}',
    '.jn-min .jn-redes{flex-direction:column;padding:8px 0 4px}',
    '.jn-rm{position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.jn-rm-box{width:100%;max-width:420px;max-height:calc(100vh - 32px);overflow-y:auto;background:var(--surface,#181120);color:var(--text,#F3EEF9);',
    'border:1px solid var(--line,#332A3D);border-radius:16px;padding:20px;font-family:Barlow,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)}',
    '.jn-rm-box h3{margin:0 0 4px;font-size:17px}',
    '.jn-rm-box p{margin:0 0 14px;font-size:12.5px;color:var(--text-dim,#B6A9C7);line-height:1.45}',
    '.jn-rm-f{display:flex;align-items:center;gap:10px;margin-bottom:10px}',
    '.jn-rm-f .jn-red{width:30px;height:30px}',
    '.jn-rm-f label{display:block;font-size:11.5px;color:var(--text-dim,#B6A9C7);margin-bottom:3px}',
    '.jn-rm-f input{width:100%;box-sizing:border-box;height:38px;padding:0 10px;border-radius:9px;border:1px solid var(--line,#332A3D);',
    'background:transparent;color:inherit;font:16px Barlow,system-ui,sans-serif}',
    '.jn-rm-f div{flex:1}',
    '.jn-rm-act{display:flex;align-items:center;gap:10px;margin-top:16px}',
    '.jn-rm-act button{height:40px;padding:0 16px;border-radius:10px;border:1px solid var(--line,#332A3D);background:transparent;color:inherit;font:600 14px Barlow,system-ui,sans-serif;cursor:pointer}',
    '.jn-rm-act .jn-rm-ok{background:#B8F725;border-color:#B8F725;color:#0F0B16}',
    '.jn-rm-st{font-size:12.5px;margin-left:auto}',
    '.jn-cm{position:fixed;z-index:121;min-width:170px;padding:6px;border-radius:12px;background:var(--surface,#181120);color:var(--text,#F3EEF9);',
    'transform-origin:top left;animation:jnMenu .14s cubic-bezier(.23,1,.32,1);',
    'border:1px solid var(--line,#332A3D);box-shadow:0 12px 32px rgba(0,0,0,.35);font-family:Barlow,system-ui,sans-serif}',
    '.jn-cm-t{padding:6px 10px 4px;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text-dim,#B6A9C7)}',
    '.jn-cm button{display:block;width:100%;text-align:left;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:inherit;font:500 13.5px Barlow,system-ui,sans-serif;cursor:pointer}',
    '.jn-cm button:hover{background:rgba(127,127,127,.14)}',
    '.jn-cm .jn-cm-del{color:#EF4444}',
    '@keyframes jnMenu{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:none}}',
    '.jn-rm-box{animation:jnMenu .18s cubic-bezier(.23,1,.32,1)}',
    // Encabezado igual en todos los Jefes (como Jefe 366): "<<" solo en un círculo y el título completo.
    '.topbar .back-link{width:38px!important;height:38px!important;min-width:38px;padding:0!important;border-radius:50%!important;display:inline-flex!important;',
    'align-items:center;justify-content:center;flex:0 0 auto!important;font-size:0!important;letter-spacing:0!important;overflow:hidden;text-overflow:clip!important;white-space:nowrap;text-decoration:none!important;gap:0!important}',
    '.topbar .back-link>*{display:none!important}',
    '.topbar .back-link::before{content:"<<";font:500 12px "Barlow",ui-monospace,monospace;letter-spacing:.04em}',
    // Con la barra lateral abierta, el título va al centro del espacio de la derecha (no de toda la pantalla).
    '@media (min-width:901px){body.jn-on .topbar h1{position:absolute!important;left:calc(var(--jn-w,0px) + (100% - var(--jn-w,0px)) / 2)!important;top:50%;',
    'transform:translate(-50%,-50%);margin:0!important;max-width:calc(100% - var(--jn-w,0px) - 240px);text-align:center}}',
    '@media (max-width:900px){.topbar h1{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;text-align:center;font-size:clamp(22px,6.4vw,28px)!important;line-height:1!important}}',
    // Teclado: se ve en qué botón estás (solo al navegar con teclado, no al tocar).
    'a:focus-visible,button:focus-visible,[role="button"]:focus-visible,summary:focus-visible{outline:2px solid #8FC400!important;outline-offset:2px}',
    // Botones: se hunden un poco al presionarlos.
    '.ask-btn:not(:disabled):active,.q-next:active,.q-back:not(:disabled):active,.sld-btn:active,.jn-toggle:active,.jn-fab:active,.jn-rm-act button:active{transform:scale(.97)}',
    '.ask-btn,.q-next,.q-back,.sld-btn,.jn-fab,.jn-rm-act button{transition:transform .12s cubic-bezier(.23,1,.32,1),background-color .15s,border-color .15s,color .15s,box-shadow .15s}',
    // Ventana de confirmar (en lugar del cuadro gris del navegador)
    '.jn-dlg p{font-size:14px!important;color:var(--text,#F3EEF9)!important;margin:0 0 4px!important}',
    '.jn-rm-act .jn-dlg-del{background:#EF4444;border-color:#EF4444;color:#fff}',
    // Estándar de marca (docs/ESTANDAR-MARCA.md): 2 letras oficiales, títulos apretados y bloques lima.
    'h1,h2,.pb-titulo{font-family:"Inter Tight",sans-serif;letter-spacing:-.025em}',
    // Escala única de letras en todos los Jefes (docs/ESTANDAR-MARCA.md): botones y campos sin letra propia
    // usan Barlow (antes salían en Arial), títulos de sección y de tarjeta con el mismo tamaño en todos.
    ':where(button,input,select,textarea){font-family:Barlow,system-ui,sans-serif}',
    ':is(.wrap,main) h2:not(.marca-grande){font-family:"Inter Tight",sans-serif!important;font-weight:800!important;font-size:clamp(22px,2.2vw,28px)!important;line-height:1.15!important}',
    ':is(.wrap,main) h3{font-family:"Inter Tight",sans-serif!important;font-weight:800!important;font-size:18px!important;line-height:1.25!important}',
    'h1,.pb-titulo{font-weight:800}',
    // Bebas Neue = la letra de la marca (logo JEFESHUB): nombre del Jefe en la barra de arriba y cifras grandes.
    '.topbar h1{font-family:"Bebas Neue",Impact,sans-serif!important;font-weight:400!important;letter-spacing:.03em!important;text-transform:uppercase;font-size:clamp(26px,2.6vw,34px)!important;line-height:1!important}',
    '.marca-grande{font-family:"Bebas Neue",Impact,sans-serif;font-weight:400;letter-spacing:.03em;text-transform:uppercase;line-height:.95}',
    '.marca-resalta{background:#C9F507;color:#0F0E0C;padding:0 .12em;box-decoration-break:clone;-webkit-box-decoration-break:clone}',
    '.marca-etiqueta{display:inline-block;background:#C9F507;color:#0F0E0C;font:700 11px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:4px 10px;border-radius:7px}',
    '.marca-opcion{height:44px;padding:0 16px;border-radius:12px;border:1px solid #E4E6DB;background:#fff;color:#0F0E0C;font:700 14px Barlow,sans-serif;cursor:pointer}',
    '.marca-opcion[aria-pressed="true"],.marca-opcion.activo{background:#0F0E0C;border-color:#0F0E0C;color:#fff}',
    // Robot trabajando mientras la IA piensa (el mismo en todos los Jefes)
    '.jnp{position:fixed;z-index:9000;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;align-items:center;gap:12px;',
    'padding:8px 18px 8px 10px;border-radius:18px;background:#fff;color:#1A1A1A;border:1px solid #E4E6DB;box-shadow:0 12px 34px rgba(0,0,0,.16);',
    'font:600 14px Barlow,system-ui,sans-serif;pointer-events:none;animation:jnpEntra .22s cubic-bezier(.23,1,.32,1)}',
    '@media (min-width:721px){body.jn-on .jnp{left:calc(var(--jn-w,0px) + (100% - var(--jn-w,0px)) / 2)}}',
    '@media (max-width:720px){.jnp{bottom:calc(76px + env(safe-area-inset-bottom,0px));max-width:calc(100vw - 32px)}}',
    '@keyframes jnpEntra{from{opacity:0;transform:translate(-50%,8px) scale(.97)}to{opacity:1;transform:translate(-50%,0)}}',
    '.jnp svg{width:74px;height:auto;flex:none;overflow:visible}',
    '.jnp.jnp-chat{position:static;transform:none;display:inline-flex;align-self:flex-start;gap:8px;margin:0 0 8px;padding:2px 10px 2px 2px;border:0;border-radius:12px;background:transparent;box-shadow:none;font-size:13.5px;max-width:100%;animation:jnpEntraChat .2s cubic-bezier(.23,1,.32,1)}',
    '.jnp.jnp-modal{z-index:2500;left:50% !important;top:50%;bottom:auto;transform:translate(-50%,-50%);padding:18px 30px 18px 18px;border-radius:24px;border:2px solid #C9F507;box-shadow:0 24px 70px rgba(0,0,0,.35);font-size:17px;animation:jnpEntraModal .25s cubic-bezier(.23,1,.32,1)}',
    '.jnp.jnp-modal svg{width:96px}.jnp.jnp-modal .jnp-txt small{font-size:14px}',
    // Dentro de un contenedor de la página (window.__jnPensandoEn), el robot va en su sitio, no fijo abajo.
    '.jnp.jnp-en-contenedor{position:static;transform:none;left:auto;bottom:auto;margin:0 auto;}',
    '@keyframes jnpEntraModal{from{opacity:0;transform:translate(-50%,-46%) scale(.96)}to{opacity:1;transform:translate(-50%,-50%)}}',
    '.jnp.jnp-chat svg{width:44px}.jnp.jnp-chat .jnp-txt small{font-size:11.5px}',
    '@keyframes jnpEntraChat{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '.jnp-txt{display:grid;gap:1px}.jnp-txt small{font-weight:500;font-size:12px;color:#5D6055}',
    '.jnp-txt small::after{content:"";display:inline-block;width:2px;height:1em;margin-left:2px;vertical-align:-2px;background:#5D6055;animation:jnpCursor .8s steps(1) infinite}',
    '@keyframes jnpCursor{50%{opacity:0}}',
    // Al deslizar, el logo grande del Jefe (arriba del chat) se hace chiquito y deja el chat a la mano.
    '.tt-hero-logo,.hero-logo,img.jefe-logo{transition:max-height .35s ease,opacity .25s ease,margin .35s ease,transform .35s ease;max-height:260px}',
    'body.jn-deslizo .tt-hero-logo,body.jn-deslizo .hero-logo,body.jn-deslizo img.jefe-logo{max-height:0!important;opacity:0;margin-top:0!important;margin-bottom:0!important;overflow:hidden}',
    // Chat a la mitad: al deslizar, la barra del chat se hace chiquita (una sola línea) y el icono del Jefe
    // queda al final, en verde (el botón de enviar ya se cambia a verde en montarDeslizar).
    '.hero-search,.hero-send,.hero-send img{transition:all .3s ease}',
    'body.jn-deslizo .hero-search{min-height:44px!important;padding:3px 6px 3px 14px!important;margin-bottom:6px!important}',
    'body.jn-deslizo .hero-search textarea,body.jn-deslizo .hero-search input{font-size:14px!important;padding:4px 0!important}',
    'body.jn-deslizo .hero-send{width:34px!important;height:34px!important}',
    'body.jn-deslizo .hero-send img{width:28px!important;height:28px!important}',
    // Sugerencias que salen al picar el chat (como YouTube), en lugar de burbujas abajo.
    '.jn-sug{position:absolute;z-index:60;background:#fff;border:1.5px solid #E4E6DB;border-radius:16px;box-shadow:0 14px 40px rgba(15,14,12,.14);padding:6px;max-height:320px;overflow:auto}',
    '.jn-sug[hidden]{display:none}',
    '.jn-sug-t{font:700 11.5px Barlow,sans-serif;color:#5D6055;text-transform:uppercase;letter-spacing:.08em;padding:8px 10px 4px}',
    '.jn-sug button{display:flex;align-items:center;gap:12px;width:100%;border:0;background:transparent;text-align:left;padding:9px 10px;border-radius:10px;cursor:pointer;font:500 15px Barlow,sans-serif;color:#0F0E0C}',
    '.jn-sug button:hover,.jn-sug button[aria-selected="true"]{background:#F6F7F1}',
    '.jn-sug button svg{width:18px;height:18px;flex:none;color:#9A9D90}',
    '.jn-sug button em{font-style:normal;font-weight:700}',
    '.jnp-robot{animation:jnpBob 1.6s ease-in-out infinite}',
    '.jnp-ant{animation:jnpPulse 1s ease-in-out infinite;transform-box:fill-box;transform-origin:center}',
    '.jnp-eye{animation:jnpBlink 3.2s infinite;transform-box:fill-box;transform-origin:center}',
    '.jnp-hand{animation:jnpType .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}.jnp-hand-r{animation-delay:.25s}',
    '.jnp-code line{stroke-dasharray:30;animation:jnpLine 1.4s linear infinite}',
    '.jnp-gear{animation:jnpSpin 3s linear infinite;transform-box:fill-box;transform-origin:center}.jnp-gear-b{animation-direction:reverse;animation-duration:2.2s}',
    '.jnp-spark{animation:jnpTwinkle 1.6s ease-in-out infinite}',
    '@keyframes jnpBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}',
    '@keyframes jnpPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.35);opacity:.65}}',
    '@keyframes jnpBlink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}',
    '@keyframes jnpType{from{transform:translateY(0)}to{transform:translateY(-5px)}}',
    '@keyframes jnpLine{0%{stroke-dashoffset:30}60%,100%{stroke-dashoffset:0}}',
    '@keyframes jnpSpin{to{transform:rotate(360deg)}}',
    '@keyframes jnpTwinkle{0%,100%{opacity:.25}50%{opacity:1}}',
    '@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}',
    // Links de trabajo (carpeta de Drive y Business Manager): mismos círculos que las redes.
    '.jn-links .jn-red-off{opacity:.38;border-style:dashed}',
    '.jn-links .jn-red-off:hover{opacity:1}',
    // Conectar el Drive: un solo botón para todos los Jefes, bajo la lista de Jefes (sale hasta que ya está conectado).
    '.jn-drive{padding:4px 12px 10px}',
    '.jn-drive[hidden]{display:none}',
    '.jn-drive-btn{width:100%;min-height:40px;padding:8px 14px;border-radius:100px;border:1.5px solid var(--accent,#C0F800);background:var(--accent,#C0F800);color:#0F0B16;font:700 14px Barlow,sans-serif;cursor:pointer}',
    '.jn-drive-btn.jn-drive-resalta{outline:3px solid #fff;outline-offset:2px}',
    '.jn-drive-msg{margin:6px 2px 0;font:600 12px Barlow,sans-serif;color:var(--text-dim,#B6A9C7)}',
    '.jn-min .jn-drive{display:none}',
    // En celular, dejar presionado abre el menú (y no el menú del navegador).
    '.jn-red{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}',
    '.jn-fab,.jn-scrim{display:none}',
    // Celular/tablet táctil: botones fáciles de tocar (44px) y campos a 16px para que el iPhone no haga zoom al escribir.
    '@media (pointer:coarse){button.copy-btn,button.filtro-pill,button.lista-pill,button.foco-pill,button.link-btn,button.btn,button.btn-danger-icon,a.btn,a.back-link{min-height:44px;display:inline-flex;align-items:center;justify-content:center}',
    'button.btn-danger-icon{min-width:44px}',
    'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),select,textarea{font-size:16px!important}}',
    '@media (pointer:coarse){.jn-red{width:40px;height:40px}.jn-red svg{width:18px;height:18px}.jn-redes{gap:8px}}',
    '@media (max-width:720px){',
    ':root{--jn-top:56px}',
    'body.jn-on{padding-left:0}',
    '.jn{width:260px;transform:translateX(-100%);box-shadow:none;z-index:90}',
    '.jn-open .jn{transform:none;box-shadow:8px 0 32px rgba(0,0,0,.5)}',
    '.jn-min .jn{width:260px}',
    '.jn-min .jn-txt,.jn-min .jn-toggle span{display:inline}',
    '.jn-min .jn-home{display:flex}',
    '.jn-foot{display:none}',
    '.jn-fab{display:flex;position:fixed;left:12px;bottom:16px;z-index:80;width:46px;height:46px;border-radius:50%;border:1px solid var(--line,#332A3D);',
    'background:var(--surface,#181120);color:var(--text,#F3EEF9);align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45)}',
    '.jn-fab svg{width:22px;height:22px}',
    '.jn-open .jn-scrim{display:block;position:fixed;inset:0;z-index:85;background:rgba(0,0,0,.55)}',
    '.jn-open .jn-fab{display:none}',
    'body.jn-on{padding-bottom:76px}',
    '}'
  ].join('');

  // Ventana para confirmar con el diseño de JefesHub (en lugar del cuadro gris del navegador).
  function confirmar(texto, ok) {
    return new Promise(function (listo) {
      var f = document.createElement('div');
      f.className = 'jn-rm';
      f.innerHTML = '<div class="jn-rm-box jn-dlg" role="alertdialog" aria-modal="true"><p></p><div class="jn-rm-act">' +
        '<button type="button" class="jn-dlg-no">Cancelar</button><button type="button" class="jn-dlg-del"></button></div></div>';
      f.querySelector('p').textContent = texto;
      f.querySelector('.jn-dlg-del').textContent = ok || 'Borrar';
      function cerrar(v) { document.removeEventListener('keydown', tecla); f.remove(); listo(v); }
      function tecla(e) { if (e.key === 'Escape') cerrar(false); }
      f.addEventListener('click', function (e) { if (e.target === f) cerrar(false); });
      f.querySelector('.jn-dlg-no').onclick = function () { cerrar(false); };
      f.querySelector('.jn-dlg-del').onclick = function () { cerrar(true); };
      document.addEventListener('keydown', tecla);
      document.body.appendChild(f);
      f.querySelector('.jn-dlg-no').focus();
    });
  }
  function avisoBreve(texto) {
    var t = document.createElement('div');
    t.className = 'jn-orden-toast';
    t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  function chevron() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function item(href, ico, nombre, activo) {
    return '<a class="jn-item' + (activo ? ' is-active' : '') + '" href="' + href + '" data-tip="' + esc(nombre) + '" title="' + esc(nombre) + '"' +
      (activo ? ' aria-current="page"' : '') + '><span class="jn-ico">' + ico + '</span><span class="jn-txt">' + esc(nombre) + '</span></a>';
  }

  // ── Redes del negocio ─────────────────────────────────────────
  // Misma llave y forma que el ADN (seccion Redes y Contenido): { website:{handle,link}, ..., whatsapp:{numero,ctas} }.
  var REDES_KEY = (tenant || 'jefeshub') + ':brand-book.redes';
  function sinArroba(h) { return h.replace(/^@/, ''); }
  var REDES = [
    { key: 'website',   nombre: 'Sitio web', ph: 'tudominio.com', link: function (h) { return 'https://' + h; },
      svg: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" fill="none" stroke="currentColor" stroke-width="2"/>' },
    { key: 'facebook',  nombre: 'Facebook', ph: 'usuario o página', link: function (h) { return 'https://facebook.com/' + h; },
      svg: '<path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.6 1.6-1.6h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.4 0-4.1 1.5-4.1 4.3v2.2H7.5V14h2.7v8z" fill="currentColor"/>' },
    { key: 'instagram', nombre: 'Instagram', ph: '@usuario', link: function (h) { return 'https://instagram.com/' + sinArroba(h); },
      svg: '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.2" cy="6.8" r="1.2" fill="currentColor"/>' },
    { key: 'tiktok',    nombre: 'TikTok', ph: '@usuario', link: function (h) { return 'https://tiktok.com/@' + sinArroba(h); },
      svg: '<path d="M16.2 3c.3 2.3 1.7 3.8 4 4v3.1c-1.5 0-2.8-.4-4-1.2v6.2a5.6 5.6 0 1 1-5.6-5.6h.6v3.2a2.5 2.5 0 1 0 1.8 2.4V3z" fill="currentColor"/>' },
    { key: 'youtube',   nombre: 'YouTube', ph: '@canal', link: function (h) { return 'https://youtube.com/@' + sinArroba(h); },
      svg: '<rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9v6l5-3z" fill="currentColor"/>' },
    { key: 'linkedin',  nombre: 'LinkedIn', ph: 'usuario', link: function (h) { return 'https://linkedin.com/in/' + sinArroba(h); },
      svg: '<path d="M5 9.5h3V20H5zM6.5 4a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zM10.5 9.5h2.9v1.5c.5-.9 1.7-1.8 3.4-1.8 3 0 3.7 2 3.7 4.6V20h-3v-5.5c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V20h-3.1z" fill="currentColor"/>' },
    { key: 'whatsapp',  nombre: 'WhatsApp', ph: 'número con lada, ej. 5215512345678',
      svg: '<path d="M4 20l1.2-3.9A8.3 8.3 0 1 1 8 18.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.2 8.6c.2-.4.6-.4.8-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .5-.1.7l-.5.6c.6 1.1 1.5 2 2.6 2.6l.6-.5c.2-.2.5-.2.7-.1l1.6.7c.3.1.4.3.4.6v.4c0 .5-.3.9-.8 1.1-.6.2-1.6.3-3.3-.6-1.7-.9-3.1-2.5-3.7-4-.5-1.4-.2-2.4.2-3.1z" fill="currentColor"/>' }
  ];
  function waLink(numero, mensaje) {
    var n = String(numero || '').replace(/[^\d]/g, '');
    if (!n) return '';
    if (n.length === 10) n = '52' + n; // numero de Mexico sin lada de pais: wa.me la necesita
    return 'https://wa.me/' + n + (mensaje ? '?text=' + encodeURIComponent(mensaje) : '');
  }
  // Acepta @usuario o el link completo (con o sin https://) sin volver a pegarle el dominio.
  function urlDe(r, h) {
    if (!h) return '';
    if (/^https?:\/\//i.test(h)) return h;
    if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(h)) return 'https://' + h;
    return r.link(h);
  }
  function linkDe(r, data) {
    var d = data[r.key] || {};
    if (r.key === 'whatsapp') return waLink(d.numero);
    return urlDe(r, d.handle || '');
  }
  function valorDe(r, data) {
    var d = data[r.key] || {};
    return (r.key === 'whatsapp' ? d.numero : d.handle) || '';
  }
  function svgRed(r) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + r.svg + '</svg>'; }

  async function leerRedes() {
    if (!window.storage) return {};
    try {
      var res = await window.storage.get(REDES_KEY);
      var v = res && res.value;
      if (typeof v === 'string') v = JSON.parse(v);
      return v && typeof v === 'object' ? v : {};
    } catch (e) { return {}; }
  }

  function pintarRedes(cont, data) {
    // Todas las redes se ven: con link abren la red; sin link (tenue) abren el editor de esa red.
    // Clic derecho (o dejar presionado en celular) edita el link de esa red.
    var html = '';
    REDES.forEach(function (r) {
      var url = linkDe(r, data);
      if (url) {
        html += '<a class="jn-red" data-k="' + r.key + '" href="' + esc(url) + '" target="_blank" rel="noopener" title="' + esc(r.nombre) + ' (clic derecho para editar)" aria-label="' + esc(r.nombre) + '">' + svgRed(r) + '</a>';
      } else {
        html += '<button type="button" class="jn-red jn-red-off" data-k="' + r.key + '" title="Agregar ' + esc(r.nombre) + '" aria-label="Agregar ' + esc(r.nombre) + '">' + svgRed(r) + '</button>';
      }
    });
    html += '<button type="button" class="jn-red jn-red-add" title="Agregar o editar mis redes" aria-label="Agregar o editar mis redes">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>';
    cont.innerHTML = html;
  }

  // Pone el valor de una red en el objeto del ADN (vacio = borrar), con la misma forma que guarda el ADN.
  function aplicarRed(actual, k, val) {
    var r = REDES.filter(function (x) { return x.key === k; })[0];
    if (k === 'whatsapp') {
      var wa = actual.whatsapp || {};
      wa.numero = val;
      if (Array.isArray(wa.ctas)) wa.ctas.forEach(function (c) { c.link = waLink(val, c.mensaje || ''); });
      actual.whatsapp = wa;
    } else {
      var d = actual[k] || {};
      d.handle = val;
      d.link = urlDe(r, val);
      actual[k] = d;
    }
  }

  // soloKey: edita solo esa red; sin el, todas.
  function abrirEditorRedes(data, alGuardar, soloKey) {
    var box = document.createElement('div');
    box.className = 'jn-rm';
    var lista = soloKey ? REDES.filter(function (r) { return r.key === soloKey; }) : REDES;
    var titulo = soloKey ? (valorDe(lista[0], data) ? 'Editar ' : 'Agregar ') + lista[0].nombre : 'Mis redes y sitio web';
    var campos = lista.map(function (r) {
      return '<div class="jn-rm-f"><span class="jn-red">' + svgRed(r) + '</span><div><label for="jn-rm-' + r.key + '">' + esc(r.nombre) + '</label>' +
        '<input id="jn-rm-' + r.key + '" data-k="' + r.key + '" placeholder="' + esc(r.ph) + '" value="' + esc(valorDe(r, data)) + '" autocomplete="off"></div></div>';
    }).join('');
    box.innerHTML = '<div class="jn-rm-box" role="dialog" aria-modal="true" aria-labelledby="jn-rm-t">' +
      '<h3 id="jn-rm-t">' + esc(titulo) + '</h3>' +
      '<p>Se guarda en tu ADN (Redes y Contenido) y aparece en la barra de todos tus Jefes. Puedes pegar el link completo o tu @usuario.' + (soloKey ? '' : ' Deja vacío lo que no uses.') + '</p>' +
      campos +
      '<div class="jn-rm-act"><button type="button" class="jn-rm-ok">Guardar</button><button type="button" class="jn-rm-x">Cancelar</button><span class="jn-rm-st"></span></div></div>';
    document.body.appendChild(box);
    var st = box.querySelector('.jn-rm-st');
    function cerrar() { box.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') cerrar(); }
    document.addEventListener('keydown', onKey);
    box.addEventListener('click', function (e) { if (e.target === box) cerrar(); });
    box.querySelector('.jn-rm-x').addEventListener('click', cerrar);
    box.querySelector('input').focus();

    box.querySelector('.jn-rm-ok').addEventListener('click', async function () {
      var btn = this;
      btn.disabled = true;
      st.style.color = ''; st.textContent = 'Guardando…';
      try {
        // Se relee lo ultimo guardado para no pisar lo demas del ADN (contenido, mensajes de WhatsApp, ubicacion...).
        var actual = await leerRedes();
        box.querySelectorAll('input[data-k]').forEach(function (inp) {
          aplicarRed(actual, inp.getAttribute('data-k'), inp.value.trim());
        });
        await window.storage.set(REDES_KEY, JSON.stringify(actual));
        alGuardar(actual);
        cerrar();
      } catch (e) {
        btn.disabled = false;
        st.style.color = '#F87171';
        st.textContent = e && e.status === 401 ? 'Token incorrecto, intenta de nuevo.' : 'No se pudo guardar.';
      }
    });
  }

  function montarRedes(nav) {
    var cont = nav.querySelector('.jn-redes');
    if (!cont) return;
    var data = {};
    pintarRedes(cont, data);
    leerRedes().then(function (d) { data = d; pintarRedes(cont, data); });
    function editar(soloKey) {
      if (!window.storage) return;
      document.body.classList.remove('jn-open');
      // Se abre con lo ultimo guardado por si se edito en el ADN en otra pestaña.
      leerRedes().then(function (d) {
        data = d;
        abrirEditorRedes(data, function (nuevo) { data = nuevo; pintarRedes(cont, data); }, soloKey);
      });
    }
    cont.addEventListener('click', function (e) {
      var b = e.target.closest('.jn-red-add, .jn-red-off');
      if (b) editar(b.getAttribute('data-k') || '');
    });
    // Clic derecho (o dejar presionado en celular): menu Copiar link / Editar / Borrar.
    var menu = null;
    function cerrarMenu() {
      if (!menu) return;
      menu.remove(); menu = null;
      document.removeEventListener('mousedown', fuera, true);
      document.removeEventListener('keydown', escMenu);
      window.removeEventListener('scroll', cerrarMenu, true);
    }
    function fuera(e) { if (menu && !menu.contains(e.target)) cerrarMenu(); }
    function escMenu(e) { if (e.key === 'Escape') cerrarMenu(); }
    async function borrar(k) {
      var r = REDES.filter(function (x) { return x.key === k; })[0];
      if (!(await confirmar('¿Borrar el link de ' + r.nombre + '? También se borra de tu ADN.'))) return;
      try {
        var actual = await leerRedes();
        aplicarRed(actual, k, '');
        await window.storage.set(REDES_KEY, JSON.stringify(actual));
        data = actual; pintarRedes(cont, data);
      } catch (e) {
        avisoBreve(e && e.status === 401 ? 'No tienes acceso para borrar este link.' : 'No se pudo borrar. Intenta de nuevo.');
      }
    }
    cont.addEventListener('contextmenu', function (e) {
      var a = e.target.closest('.jn-red[data-k]');
      if (!a) return;
      e.preventDefault();
      var k = a.getAttribute('data-k');
      // Sin link no hay que copiar ni borrar: se abre directo para agregarlo.
      if (a.classList.contains('jn-red-off')) { editar(k); return; }
      cerrarMenu();
      var r = REDES.filter(function (x) { return x.key === k; })[0];
      var url = a.getAttribute('href');
      menu = document.createElement('div');
      menu.className = 'jn-cm';
      menu.setAttribute('role', 'menu');
      menu.innerHTML = '<div class="jn-cm-t">' + esc(r.nombre) + '</div>' +
        '<button type="button" role="menuitem" data-a="copiar">Copiar link</button>' +
        '<button type="button" role="menuitem" data-a="editar">Editar</button>' +
        '<button type="button" role="menuitem" data-a="borrar" class="jn-cm-del">Borrar</button>';
      document.body.appendChild(menu);
      var x = Math.min(e.clientX, window.innerWidth - menu.offsetWidth - 8);
      var y = Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 8);
      menu.style.left = Math.max(8, x) + 'px';
      menu.style.top = Math.max(8, y) + 'px';
      menu.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-a]');
        if (!b) return;
        var acc = b.getAttribute('data-a');
        if (acc === 'copiar') {
          var listo = function () { b.textContent = 'Copiado ✓'; setTimeout(cerrarMenu, 700); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(listo, function () { prompt('Copia el link:', url); cerrarMenu(); });
          else { prompt('Copia el link:', url); cerrarMenu(); }
          return;
        }
        cerrarMenu();
        if (acc === 'editar') editar(k);
        else if (acc === 'borrar') borrar(k);
      });
      document.addEventListener('mousedown', fuera, true);
      document.addEventListener('keydown', escMenu);
      window.addEventListener('scroll', cerrarMenu, true);
    });
  }

  // ── Orden de los Jefes en la barra ───────────────────────────────
  // Cada hub guarda su propio orden en <hub>:jefes-orden (lista de slugs). Sin orden guardado se usa
  // el de JEFES de arriba. Los Jefes que se agreguen después y no estén en la lista van al final.
  var ORDEN_KEY = (tenant || 'jefeshub') + ':jefes-orden';

  function aplicarOrden(cont, slugs) {
    if (!Array.isArray(slugs) || !slugs.length) return;
    slugs.forEach(function (sl) {
      var el = cont.querySelector('.jn-item[data-slug="' + sl + '"]');
      if (el) cont.appendChild(el);
    });
    Array.prototype.forEach.call(cont.querySelectorAll('.jn-item[data-slug]'), function (el) {
      if (slugs.indexOf(el.getAttribute('data-slug')) < 0) cont.appendChild(el);
    });
  }

  function montarOrden(nav) {
    var cont = nav.querySelector('.jn-jefes');
    if (!cont) return;

    // window.storage.get devuelve también lo guardado solo en este dispositivo (si la subida falló).
    var lectura = window.storage && window.storage.get
      ? window.storage.get(ORDEN_KEY)
      : fetch('/api/storage/' + encodeURIComponent(ORDEN_KEY), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; });
    Promise.resolve(lectura)
      .then(function (d) {
        var v = d && d.value;
        if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
        aplicarOrden(cont, v);
      }).catch(function () {});

    function visibles() {
      return Array.prototype.filter.call(cont.querySelectorAll('.jn-item[data-slug]'), function (el) { return el.style.display !== 'none'; });
    }
    function aviso(texto) {
      var t = document.createElement('div');
      t.className = 'jn-orden-toast';
      t.textContent = texto;
      document.body.appendChild(t);
      setTimeout(function () { t.remove(); }, 1600);
    }
    function guardarOrden() {
      var slugs = Array.prototype.map.call(cont.querySelectorAll('.jn-item[data-slug]'), function (el) { return el.getAttribute('data-slug'); });
      var p = window.storage && window.storage.set ? window.storage.set(ORDEN_KEY, JSON.stringify(slugs)) : Promise.reject();
      p.then(function () { aviso('Orden guardado ✓'); }, function () { aviso('Orden guardado en este dispositivo'); });
    }

    // Arrastrar: con el mouse basta presionar y deslizar; en celular se deja el dedo un momento
    // (así deslizar normal sigue moviendo la barra) y luego se desliza.
    var arr = null, suprimirClic = false;
    function empezar() {
      if (!arr) return;
      arr.activo = true;
      arr.orden0 = visibles().map(function (el) { return el.getAttribute('data-slug'); }).join(',');
      arr.el.classList.add('jn-arrastrando');
      cont.classList.add('jn-ordenando');
      try { arr.el.setPointerCapture(arr.id); } catch (e) {}
      if (arr.tipo === 'touch' && navigator.vibrate) navigator.vibrate(15);
    }
    function terminar() {
      if (!arr) return;
      clearTimeout(arr.timer);
      if (arr.activo) {
        arr.el.classList.remove('jn-arrastrando');
        cont.classList.remove('jn-ordenando');
        suprimirClic = true;
        setTimeout(function () { suprimirClic = false; }, 400);
        var ahora = visibles().map(function (el) { return el.getAttribute('data-slug'); }).join(',');
        if (ahora !== arr.orden0) guardarOrden();
      }
      arr = null;
    }
    cont.addEventListener('dragstart', function (e) { e.preventDefault(); }); // sin el arrastre nativo de links
    cont.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.jn-item[data-slug]');
      if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
      arr = { el: el, id: e.pointerId, y0: e.clientY, tipo: e.pointerType, activo: false };
      if (e.pointerType !== 'mouse') arr.timer = setTimeout(empezar, 380);
    });
    cont.addEventListener('pointermove', function (e) {
      if (!arr || e.pointerId !== arr.id) return;
      var dy = e.clientY - arr.y0;
      if (!arr.activo) {
        if (arr.tipo !== 'mouse') { if (Math.abs(dy) > 8) { clearTimeout(arr.timer); arr = null; } return; } // deslizar normal
        if (Math.abs(dy) < 6) return;
        empezar();
      }
      e.preventDefault();
      // El Jefe va directo al lugar bajo el cursor (aunque el movimiento sea rápido y salte varios lugares).
      var otros = visibles().filter(function (el) { return el !== arr.el; });
      var destino = null;
      for (var k = 0; k < otros.length; k++) {
        var r = otros[k].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) { destino = otros[k]; break; }
      }
      if (destino) { if (arr.el.nextSibling !== destino) cont.insertBefore(arr.el, destino); }
      else if (otros.length) { var ult = otros[otros.length - 1]; if (ult.nextSibling !== arr.el) cont.insertBefore(arr.el, ult.nextSibling); }
    });
    cont.addEventListener('pointerup', terminar);
    cont.addEventListener('pointercancel', terminar);
    // Mientras se arrastra con el dedo la página no se mueve, y no sale el menú del navegador.
    cont.addEventListener('touchmove', function (e) { if (arr && arr.activo) e.preventDefault(); }, { passive: false });
    cont.addEventListener('contextmenu', function (e) { if (arr) e.preventDefault(); });
    // Soltar después de arrastrar no abre el Jefe.
    cont.addEventListener('click', function (e) {
      if (suprimirClic) { e.preventDefault(); e.stopPropagation(); suprimirClic = false; }
    }, true);
  }

  // ── Dejar presionado (celular) = clic derecho ─────────────────────
  // Android ya manda "contextmenu" al dejar presionado, pero iPhone no: aquí se simula para que el menú
  // Copiar / Editar / Borrar salga igual en todos. El clic que viene al soltar se cancela.
  function presionLarga(cont) {
    if (!cont) return;
    var t = null, x = 0, y = 0, objetivo = null, disparado = false;
    cont.addEventListener('touchstart', function (e) {
      var el = e.target.closest('.jn-red');
      if (!el || e.touches.length !== 1) return;
      objetivo = el; x = e.touches[0].clientX; y = e.touches[0].clientY; disparado = false;
      clearTimeout(t);
      t = setTimeout(function () {
        disparado = true;
        objetivo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
      }, 550);
    }, { passive: true });
    function cancelar() { clearTimeout(t); }
    cont.addEventListener('touchmove', function (e) {
      var tt = e.touches[0];
      if (tt && (Math.abs(tt.clientX - x) > 10 || Math.abs(tt.clientY - y) > 10)) cancelar();
    }, { passive: true });
    cont.addEventListener('touchend', cancelar);
    cont.addEventListener('touchcancel', cancelar);
    cont.addEventListener('click', function (e) {
      if (disparado) { e.preventDefault(); e.stopPropagation(); disparado = false; }
    }, true);
  }

  // Menú Copiar link / Editar / Borrar (mismo estilo que el de las redes).
  function abrirMenu(e, titulo, url, onEditar, onBorrar) {
    var viejo = document.querySelector('.jn-cm');
    if (viejo) viejo.remove();
    var menu = document.createElement('div');
    menu.className = 'jn-cm';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = '<div class="jn-cm-t">' + esc(titulo) + '</div>' +
      '<button type="button" role="menuitem" data-a="copiar">Copiar link</button>' +
      '<button type="button" role="menuitem" data-a="editar">Editar</button>' +
      '<button type="button" role="menuitem" data-a="borrar" class="jn-cm-del">Borrar</button>';
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 8)) + 'px';
    function cerrar() {
      menu.remove();
      document.removeEventListener('mousedown', fuera, true);
      document.removeEventListener('touchstart', fuera, true);
      document.removeEventListener('keydown', escTecla);
      window.removeEventListener('scroll', cerrar, true);
    }
    function fuera(ev) { if (!menu.contains(ev.target)) cerrar(); }
    function escTecla(ev) { if (ev.key === 'Escape') cerrar(); }
    menu.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-a]');
      if (!b) return;
      var acc = b.getAttribute('data-a');
      if (acc === 'copiar') {
        var listo = function () { b.textContent = 'Copiado ✓'; setTimeout(cerrar, 700); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(listo, function () { prompt('Copia el link:', url); cerrar(); });
        else { prompt('Copia el link:', url); cerrar(); }
        return;
      }
      cerrar();
      if (acc === 'editar') onEditar();
      else if (acc === 'borrar') onBorrar();
    });
    setTimeout(function () {
      document.addEventListener('mousedown', fuera, true);
      document.addEventListener('touchstart', fuera, true);
    }, 0);
    document.addEventListener('keydown', escTecla);
    window.addEventListener('scroll', cerrar, true);
  }

  // ── Links de trabajo (en todos los Jefes) ──────────────────────────
  // La carpeta de Drive y el Business Manager. Se guardan en las mismas llaves que usa el Jefe de
  // Anuncios (<hub>:anuncios-carpeta-link y <hub>:anuncios-bm-link; el valor es el link en JSON), así que
  // lo que se pegue ahí o aquí es lo mismo. Clic abre el link; clic derecho o dejar presionado: Copiar /
  // Editar / Borrar; si falta, clic abre la caja para pegarlo.
  var HUB = tenant || 'jefeshub';
  // Link de la carpeta «Hub de Jefes» del Drive del cliente (fijo). Si aún no se ha conectado el Drive, abre Mi unidad.
  function carpetaHubId() {
    try { return localStorage.getItem('jh-nube-raiz:' + HUB) || ''; } catch (e) { return ''; }
  }
  function carpetaHubHref() {
    var id = carpetaHubId();
    if (id) return 'https://drive.google.com/drive/folders/' + encodeURIComponent(id);
    return (prefix || '') + '/archivos?conectar=1'; // aún no hay carpeta guardada: se abre «Mis archivos» con el botón de conectar resaltado
  }
  var LINKS = [
    { k: 'bm', key: HUB + ':anuncios-bm-link', titulo: 'Business Manager (Meta Ads)', ph: 'Pega el link de tu Business Manager',
      ayuda: 'Entra a business.facebook.com, abre tu negocio y copia la dirección de la barra del navegador.',
      svg: '<path d="M6.6 8C4.2 8 2.6 10 2.6 12s1.6 4 4 4c2.2 0 3.6-1.7 5.4-4s3.2-4 5.4-4c2.4 0 4 2 4 4s-1.6 4-4 4c-2.2 0-3.6-1.7-5.4-4S8.8 8 6.6 8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' }
  ];
  function hrefDe(v) { v = (v || '').trim(); return !v ? '' : /^https?:\/\//i.test(v) ? v : 'https://' + v; }

  // Botón «Conectar mi Drive» bajo la lista de Jefes: se configura una vez para todos los Jefes.
  // Desaparece cuando ya se conectó en este navegador (JHNube.yaConecto). Carga js/nube-drive.js si la página no lo trae.
  function montarDrive(nav) {
    var box = nav.querySelector('.jn-drive');
    if (!box) return;
    function pintar() {
      var conecto = !!(window.JHNube && JHNube.yaConecto());
      box.hidden = conecto;
      box.innerHTML = conecto ? '' : '<button type="button" class="jn-drive-btn">Conectar mi Drive</button>';
      if (!conecto && /[?&]conectar=1/.test(location.search)) {
        var b = box.querySelector('.jn-drive-btn');
        if (b) b.classList.add('jn-drive-resalta');
      }
    }
    box.addEventListener('click', function (e) {
      if (!e.target.closest('.jn-drive-btn') || !window.JHNube) return;
      JHNube.conectar().then(function () {
        pintar();
        document.dispatchEvent(new Event('jh-drive-conectado'));
      }).catch(function () {
        box.insertAdjacentHTML('beforeend', '<p class="jn-drive-msg">No se conectó tu Drive. Intenta de nuevo.</p>');
      });
    });
    function esperar(n) {
      if (window.JHNube) return pintar();
      if (n === 0 && !document.querySelector('script[src="/js/nube-drive.js"]')) {
        var s = document.createElement('script');
        s.src = '/js/nube-drive.js';
        document.head.appendChild(s);
      }
      if (n < 60) setTimeout(function () { esperar(n + 1); }, 100);
    }
    esperar(0);
  }

  function montarLinks(nav) {
    var cont = nav.querySelector('.jn-links');
    if (!cont) return;
    var valores = {};
    function pintar() {
      // «Mis archivos» va primero en la fila de links: abre las carpetas de la nube en todos los Jefes.
      // Carpeta fija (no se edita): abre «Hub de Jefes» en el Drive del cliente; se crea al conectar el Drive.
      var FOLDER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      var conectado = !!carpetaHubId();
      var tituloCarpeta = conectado ? 'Carpeta Hub de Jefes en tu Drive' : 'Conecta tu Drive para crear la carpeta Hub de Jefes';
      // Con el Drive conectado, la carpeta abre en una pestaña nueva (no saca de la plataforma).
      var abreNueva = conectado ? ' target="_blank" rel="noopener"' : '';
      var carpetaFija = '<a class="jn-red" href="' + esc(carpetaHubHref()) + '"' + abreNueva + ' title="' + tituloCarpeta + '" aria-label="' + tituloCarpeta + '">' + FOLDER + '</a>';
      var misArchivos = '<a class="jn-red" href="' + prefix + '/archivos" title="Mis archivos" aria-label="Mis archivos">' + FOLDER + '</a>';
      cont.innerHTML = '<div class="jn-sec">Links de trabajo</div><div class="jn-redes">' + misArchivos + carpetaFija + LINKS.map(function (l) {
        var v = (valores[l.k] || '').trim();
        var svg = '<svg viewBox="0 0 24 24" aria-hidden="true">' + l.svg + '</svg>';
        return v
          ? '<a class="jn-red" data-l="' + l.k + '" href="' + esc(hrefDe(v)) + '" target="_blank" rel="noopener" title="' + esc(l.titulo) + ' (clic derecho para editar)" aria-label="' + esc(l.titulo) + '">' + svg + '</a>'
          : '<button type="button" class="jn-red jn-red-off" data-l="' + l.k + '" title="Pegar el link: ' + esc(l.titulo) + '" aria-label="Pegar el link: ' + esc(l.titulo) + '">' + svg + '</button>';
      }).join('') + (window.__jnLinkExtras || []).map(function (x) {
        // Círculos propios de una página (ej. Inspiración en el Jefe de Contenido): la página dice qué dibujar y qué abrir.
        var off = x.vacio && x.vacio() ? ' jn-red-off' : '';
        return '<button type="button" class="jn-red jn-red-extra' + off + '" data-x="' + esc(x.k) + '" title="' + esc(x.titulo) + '" aria-label="' + esc(x.titulo) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + x.svg + '</svg></button>';
      }).join('') + '</div>';
    }
    var intentos = 0;
    function leer() {
      // En algunas páginas la barra carga antes que js/storage-client.js: se reintenta un momento después.
      if (!window.storage || !window.storage.get) {
        if (intentos++ < 10) setTimeout(leer, 400);
        return Promise.resolve();
      }
      return Promise.all(LINKS.map(function (l) {
        return window.storage.get(l.key).then(function (r) {
          var v = r && r.value;
          if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { /* texto plano */ } }
          valores[l.k] = typeof v === 'string' ? v : '';
        }).catch(function () {});
      })).then(pintar);
    }
    function guardar(l, v) {
      valores[l.k] = v;
      pintar();
      var p = window.storage && window.storage.set ? window.storage.set(l.key, JSON.stringify(v)) : Promise.reject();
      return Promise.resolve(p).catch(function () {}).then(function () {
        window.dispatchEvent(new CustomEvent('jefes-links-cambio', { detail: { k: l.k, valor: v } }));
      });
    }
    function editar(l) {
      var box = document.createElement('div');
      box.className = 'jn-rm';
      box.innerHTML = '<div class="jn-rm-box" role="dialog" aria-modal="true" aria-labelledby="jn-lk-t">' +
        '<h3 id="jn-lk-t">' + esc(l.titulo) + '</h3><p>' + esc(l.ayuda) + ' Queda guardado y lo tienes a la mano en todos tus Jefes.</p>' +
        '<div class="jn-rm-f"><div><label for="jn-lk-in">Link</label><input id="jn-lk-in" placeholder="' + esc(l.ph) + '" value="' + esc(valores[l.k] || '') + '" autocomplete="off"></div></div>' +
        '<div class="jn-rm-act"><button type="button" class="jn-rm-ok">Guardar</button><button type="button" class="jn-rm-x">Cancelar</button></div></div>';
      document.body.appendChild(box);
      document.body.classList.remove('jn-open');
      var input = box.querySelector('input');
      function cerrar() { box.remove(); }
      box.addEventListener('click', function (e) { if (e.target === box) cerrar(); });
      box.querySelector('.jn-rm-x').addEventListener('click', cerrar);
      box.querySelector('.jn-rm-ok').addEventListener('click', function () { guardar(l, input.value.trim()); cerrar(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { guardar(l, input.value.trim()); cerrar(); }
        if (e.key === 'Escape') cerrar();
      });
      input.focus();
    }
    function deEl(el) { var k = el.getAttribute('data-l'); return LINKS.filter(function (x) { return x.k === k; })[0]; }
    cont.addEventListener('click', function (e) {
      var ex = e.target.closest('.jn-red-extra');
      if (ex) {
        var x = (window.__jnLinkExtras || []).filter(function (z) { return z.k === ex.getAttribute('data-x'); })[0];
        if (x && x.onClick) x.onClick(ex);
        return;
      }
      var b = e.target.closest('.jn-red-off[data-l]');
      if (b) editar(deEl(b));
    });
    cont.addEventListener('contextmenu', function (e) {
      var el = e.target.closest('.jn-red[data-l]');
      if (!el) return;
      e.preventDefault();
      var l = deEl(el);
      if (el.classList.contains('jn-red-off')) { editar(l); return; }
      abrirMenu(e, l.titulo, el.getAttribute('href'), function () { editar(l); }, function () {
        confirmar('¿Borrar el link de ' + l.titulo + '?').then(function (si) { if (si) guardar(l, ''); });
      });
    });
    presionLarga(cont);
    // Si otra parte de la página (ej. las casillas del Jefe de Anuncios) cambia un link, se vuelve a leer.
    window.__jnLinksRecargar = leer;
    window.__jnLinksRepintar = pintar;
    pintar();
    leer();
  }

  // ── Robot trabajando: mientras un Jefe espera la respuesta de la IA (cualquier POST a /api/ menos
  // storage y check-link) sale el robotsito tecleando DENTRO de la caja del chat, justo arriba de donde se
  // escribió (si no se escribió nada antes, abajo al centro), para que no parezca que se congeló.
  // Es el mismo dibujo del Jefe de Resultados. Otras partes de la página pueden usarlo con
  // window.__jnPensando.mostrar('texto') / .ocultar().
  var ROBOT_SVG = '<svg viewBox="0 0 240 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<g class="jnp-gear" transform="translate(36 48)"><circle r="13" fill="none" stroke="#111" stroke-width="7" stroke-dasharray="5.1 5.1"/><circle r="9" fill="#C0F800" stroke="#111" stroke-width="3"/><circle r="3" fill="#111"/></g>' +
    '<g class="jnp-gear jnp-gear-b" transform="translate(208 70)"><circle r="9" fill="none" stroke="#111" stroke-width="6" stroke-dasharray="3.6 3.6"/><circle r="6" fill="#fff" stroke="#111" stroke-width="3"/><circle r="2" fill="#111"/></g>' +
    '<g class="jnp-spark"><circle cx="184" cy="26" r="3" fill="#C0F800" stroke="#111" stroke-width="1.5"/><circle cx="198" cy="42" r="2" fill="#C0F800" stroke="#111" stroke-width="1.2"/><circle cx="64" cy="22" r="2.4" fill="#C0F800" stroke="#111" stroke-width="1.2"/></g>' +
    '<g class="jnp-robot"><line x1="120" y1="26" x2="120" y2="42" stroke="#111" stroke-width="4" stroke-linecap="round"/>' +
    '<circle class="jnp-ant" cx="120" cy="22" r="7" fill="#C0F800" stroke="#111" stroke-width="3.5"/>' +
    '<rect x="82" y="42" width="76" height="58" rx="22" fill="#fff" stroke="#111" stroke-width="4"/>' +
    '<rect x="72" y="60" width="10" height="22" rx="5" fill="#C0F800" stroke="#111" stroke-width="3"/><rect x="158" y="60" width="10" height="22" rx="5" fill="#C0F800" stroke="#111" stroke-width="3"/>' +
    '<rect x="92" y="55" width="56" height="32" rx="14" fill="#111"/>' +
    '<ellipse class="jnp-eye" cx="108" cy="71" rx="6" ry="8" fill="#C0F800"/><ellipse class="jnp-eye" cx="132" cy="71" rx="6" ry="8" fill="#C0F800"/>' +
    '<rect x="96" y="100" width="48" height="26" rx="10" fill="#C0F800" stroke="#111" stroke-width="4"/><circle cx="120" cy="113" r="4.5" fill="#fff" stroke="#111" stroke-width="2.5"/></g>' +
    '<rect x="58" y="136" width="124" height="10" rx="5" fill="#111"/>' +
    '<path d="M70 136 L80 112 H160 L170 136 Z" fill="#f0f0f0" stroke="#111" stroke-width="4" stroke-linejoin="round"/>' +
    '<g class="jnp-code" stroke="#4E7A00" stroke-width="3" stroke-linecap="round"><line x1="94" y1="121" x2="122" y2="121"/><line x1="94" y1="129" x2="140" y2="129" style="animation-delay:.25s"/><line x1="128" y1="121" x2="146" y2="121" style="animation-delay:.5s"/></g>' +
    '<circle class="jnp-hand" cx="102" cy="124" r="7" fill="#C0F800" stroke="#111" stroke-width="3.5"/><circle class="jnp-hand jnp-hand-r" cx="138" cy="124" r="7" fill="#C0F800" stroke="#111" stroke-width="3.5"/></svg>';
  window.__jnRobotSvg = ROBOT_SVG; // el robot, para páginas que lo quieran dibujar dentro de un cuadro propio
  // Mismo texto en todos los Jefes: "Dame un momento… Como Jefe de ___ te daré la mejor respuesta" (se va escribiendo).
  function jefeActual() { var j = JEFES.filter(esActivo)[0]; return j ? j.nombre : 'tu Jefe'; }
  function fraseJefe() { return 'Como ' + jefeActual() + ' te daré la mejor respuesta'; }
  // Lo que se escribió en el buscador de Jefes (o "Hablemos de…" del 366) llega ya escrito al chat de este Jefe.
  // El buscador lo deja en sessionStorage ('jh-pregunta'); aquí se pone en la caja del chat y se manda solo.
  function ponerPreguntaDelBuscador() {
    var p = null;
    try { p = JSON.parse(sessionStorage.getItem('jh-pregunta') || 'null'); } catch (e) { return; }
    if (!p || !p.texto || Date.now() - (p.t || 0) > 3 * 60 * 1000) return;
    var intentos = 0;
    (function poner() {
      var visible = function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      var campos = Array.prototype.slice.call(document.querySelectorAll('#heroSearchInput, [class*="chat"] textarea, [id*="chat"] textarea, [class*="chat"] input[type="text"], textarea'))
        .filter(function (el) { return !el.closest('.jn, .jn-rm') && !el.disabled && !el.readOnly && visible(el); });
      var c = campos[0];
      if (!c) { if (intentos++ < 12) setTimeout(poner, 500); return; }
      try { sessionStorage.removeItem('jh-pregunta'); } catch (e) { /* nada */ }
      var hayFoto = adjuntarFotoDelBuscador();
      c.value = p.texto;
      c.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(function () { enviarCampo(c); }, hayFoto ? 1800 : 400);
    })();
  }

  // Foto que se adjuntó en la burbuja del buscador: se pone en el campo de imagen del Jefe (si tiene uno) antes de mandar.
  function adjuntarFotoDelBuscador() {
    var f = null;
    try { f = JSON.parse(sessionStorage.getItem('jh-pregunta-foto') || 'null'); sessionStorage.removeItem('jh-pregunta-foto'); } catch (e) { return false; }
    var inp = document.getElementById('go-pregunta-img');
    if (!f || !f.data || !inp || typeof DataTransfer === 'undefined') return false;
    try {
      var partes = f.data.split(','), mime = (partes[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
      var bin = atob(partes[1]), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var dt = new DataTransfer();
      dt.items.add(new File([arr], f.nombre || 'foto.jpg', { type: mime }));
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch (e) { return false; }
  }

  // Manda lo que hay en la caja: con el botón de enviar de su misma zona o, si no hay, con Enter.
  function enviarCampo(c) {
    var cont = c.closest('form, .hero-search, .hero-pill-wrap, .caja, [class*="chat"], [id*="chat"]') || c.parentElement;
    var botones = cont ? Array.prototype.slice.call(cont.querySelectorAll('button')) : [];
    var envio = botones.filter(function (b) {
      if (b.disabled || b.closest('.jn, .jn-rm, .gj-card')) return false;
      return /enviar|send/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.title || '') + ' ' + b.className + ' ' + b.id);
    })[0];
    if (envio) { envio.click(); return; }
    c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  }

  // ── Sugerencias al picar el chat (tipo YouTube) ─────────────────────────────
  // window.__jnSugerir(campo, lista(texto) -> [textos], alElegir(texto)?, titulo?): al picar el campo sale la lista
  // debajo; al escribir se filtra; flechas + Enter o clic eligen. Sin alElegir: pone el texto y lo manda (Enter).
  var LUPA_SUG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  function sinAcentos(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function sugerir(campo, lista, alElegir, titulo) {
    if (!campo || campo.__jnSug) return;
    campo.__jnSug = true;
    var caja = document.createElement('div');
    caja.className = 'jn-sug'; caja.hidden = true; caja.setAttribute('role', 'listbox');
    document.body.appendChild(caja);
    var opciones = [], sel = -1;
    function colocar() {
      var r = campo.getBoundingClientRect();
      var host = campo.closest('.hero-search, .hero-pill-wrap, form') || campo;
      var rh = host.getBoundingClientRect();
      caja.style.left = (rh.left + window.scrollX) + 'px';
      caja.style.top = (Math.max(r.bottom, rh.bottom) + window.scrollY + 8) + 'px';
      caja.style.width = Math.max(260, rh.width) + 'px';
    }
    function elegir(t) {
      caja.hidden = true;
      if (alElegir) { alElegir(t); return; }
      campo.value = t;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
    function pintar() {
      var txt = (campo.value || '').trim();
      if (document.activeElement !== campo || /(^|\s)@\S*$/.test(txt)) { caja.hidden = true; return; }
      var pal = sinAcentos(txt).split(/\s+/).filter(Boolean);
      var todas = (lista(txt) || []).filter(Boolean);
      opciones = (pal.length ? todas.filter(function (t) { var n = ' ' + sinAcentos(t); return pal.every(function (p) { return n.indexOf(' ' + p) >= 0 || n.indexOf(p) >= 0; }); }) : todas).slice(0, 6);
      if (sel >= opciones.length) sel = -1;
      if (!opciones.length) { caja.hidden = true; return; }
      caja.innerHTML = (txt ? '' : '<div class="jn-sug-t">' + esc(titulo || 'Sugerencias para ti') + '</div>') + opciones.map(function (t, i) {
        return '<button type="button" role="option" data-i="' + i + '" aria-selected="' + (i === sel) + '">' + LUPA_SUG + '<span>' + esc(t) + '</span></button>';
      }).join('');
      colocar();
      caja.hidden = false;
    }
    caja.addEventListener('mousedown', function (e) { e.preventDefault(); var b = e.target.closest('button[data-i]'); if (b) elegir(opciones[+b.getAttribute('data-i')]); });
    campo.addEventListener('focus', pintar);
    campo.addEventListener('click', pintar);
    campo.addEventListener('input', function () { sel = -1; pintar(); });
    campo.addEventListener('blur', function () { setTimeout(function () { caja.hidden = true; }, 150); });
    campo.addEventListener('keydown', function (e) {
      if (caja.hidden || !opciones.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % opciones.length; pintar(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = sel <= 0 ? opciones.length - 1 : sel - 1; pintar(); }
      else if (e.key === 'Enter' && sel >= 0 && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); elegir(opciones[sel]); }
      else if (e.key === 'Escape') caja.hidden = true;
    }, true);
    window.addEventListener('resize', function () { if (!caja.hidden) colocar(); });
    window.addEventListener('scroll', function () { if (!caja.hidden) colocar(); }, true);
  }
  window.__jnSugerir = sugerir;

  // Sugerencias de los Jefes que no las traían en su chat.
  var SUG_JEFE = {
    'jefe-temporada': { campo: '#chat-input', lista: ['Ayúdame a armar mi próxima campaña', '¿Qué fechas importantes vienen?', 'Ideas para mi precampaña', 'Mensajes para la postcampaña', '¿Qué oferta me conviene para esta temporada?'] },
    'jefe-366': { campo: '#heroSearchInput', lista: ['¿Qué me toca hacer esta semana?', 'Revisa mi estrategia de este mes', 'Arma mi Documento Maestro', '¿Cuál producto me conviene impulsar ahora?', 'Quiero agregar un producto o servicio nuevo'] },
  };
  function montarSugerenciasJefe() {
    var j = JEFES.filter(esActivo)[0]; if (!j || !SUG_JEFE[j.slug]) return;
    var cfg = SUG_JEFE[j.slug];
    // El chat puede aparecer después (por ejemplo, al crear la primera campaña): se espera a que exista.
    function buscar() {
      var c = document.querySelector(cfg.campo);
      if (c) sugerir(c, function () { return cfg.lista; }, null, 'Sugerencias de tu ' + j.nombre);
      return !!c;
    }
    if (buscar()) return;
    try { var mo = new MutationObserver(function () { if (buscar()) mo.disconnect(); }); mo.observe(document.body, { childList: true, subtree: true }); } catch (e) { /* nada */ }
  }

  // Al deslizar: el logo grande del Jefe se hace chiquito. El icono del Jefe al final del chat va en verde.
  function montarDeslizar() {
    var on = false;
    // Se achica al pasar de 40 px y solo regresa hasta arriba del todo (así no parpadea cuando la página es corta).
    function revisar() { var y = window.scrollY, v = on ? y > 2 : y > 40; if (v !== on) { on = v; document.body.classList.toggle('jn-deslizo', v); } }
    window.addEventListener('scroll', revisar, { passive: true });
    revisar();
    function verde() {
      Array.prototype.forEach.call(document.querySelectorAll('.hero-send img'), function (im) {
        var src = im.getAttribute('src') || '';
        if (/-logo-negro\.webp$/.test(src)) im.setAttribute('src', src.replace('-logo-negro.webp', '-logo-lima.webp'));
      });
    }
    verde();
    try { new MutationObserver(verde).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* nada */ }
  }

  function montarPensando() {
    var orig = window.fetch;
    if (!orig || orig.__jnPensando) return;
    var activos = 0, espera = null, caja = null, giro = null, manual = false;
    // Caja del chat donde la persona escribió (en los últimos 20 s, justo antes de mandar): el robot sale
    // justo arriba de ella. Si no hay (por ejemplo un botón "Generar"), sale abajo al centro como antes.
    var campo = null, campoT = 0;
    function esCampo(el) {
      if (!el || !el.closest || el.closest('.jn, .jn-rm, .jnp')) return false;
      if (el.isContentEditable) return true;
      if (el.tagName === 'TEXTAREA') return true;
      return el.tagName === 'INPUT' && /^(text|search|)$/i.test(el.getAttribute('type') || '');
    }
    document.addEventListener('focusin', function (e) { if (esCampo(e.target)) { campo = e.target; campoT = Date.now(); } }, true);
    document.addEventListener('input', function (e) { if (esCampo(e.target)) { campo = e.target; campoT = Date.now(); } }, true);
    // El robot sale SOLO cuando la persona pidió algo (picó, tecleó o mandó un mensaje hace poco).
    // Lo que la página pide sola al abrir un Jefe (sugerencias, ideas del día…) ya no lo hace salir.
    var gestoT = 0;
    function gesto(e) { if (!e || e.isTrusted !== false) gestoT = Date.now(); }
    document.addEventListener('pointerdown', gesto, true);
    document.addEventListener('keydown', gesto, true);
    function lapidio() { return Date.now() - gestoT < 4000; }
    // Lo mete dentro de la caja del chat, justo antes del renglón donde se escribe (sube por los renglones
    // en fila, como "campo + botón Enviar", para no quedar al lado del campo).
    function renglon(el) {
      var w = el;
      for (var i = 0; i < 4 && w.parentElement && w.parentElement !== document.body; i++) {
        var cs = getComputedStyle(w.parentElement);
        var enFila = (/flex/.test(cs.display) && /^row/.test(cs.flexDirection)) || (/grid/.test(cs.display) && cs.gridTemplateColumns.split(' ').length > 1);
        if (!enFila) break;
        w = w.parentElement;
      }
      return w;
    }
    function colocar() {
      if (!caja) return;
      // Opcional: una página puede pedir que el robot salga dentro de un contenedor suyo (window.__jnPensandoEn).
      // Va primero, también dentro del editor de un post, para que el robot quede donde lo pidió la página.
      var dentro = window.__jnPensandoEn;
      if (dentro && document.contains(dentro)) {
        if (caja.parentElement !== dentro) dentro.appendChild(caja);
        caja.classList.remove('jnp-chat', 'jnp-modal');
        caja.classList.add('jnp-en-contenedor');
        return;
      }
      // Con una ventana abierta (por ejemplo el editor de un post) el robot sale grande en el centro, sobre la ventana,
      // para que se note que algo se está haciendo y no se cierre.
      if (document.getElementById('ed-overlay')) {
        if (caja.parentElement !== document.body) document.body.appendChild(caja);
        caja.classList.remove('jnp-chat', 'jnp-en-contenedor');
        caja.classList.add('jnp-modal');
        return;
      }
      caja.classList.remove('jnp-modal');
      // Si no se pasa contenedor, todo sigue igual para los demás Jefes.
      var r = campo && document.contains(campo) && Date.now() - campoT < 20000 ? campo.getBoundingClientRect() : null;
      var visible = r && r.width > 0 && r.height > 0;
      if (visible) {
        var w = renglon(campo);
        if (caja.nextSibling !== w) w.parentElement.insertBefore(caja, w);
        caja.classList.add('jnp-chat');
      } else {
        caja.classList.remove('jnp-chat');
        if (caja.parentElement !== document.body) document.body.appendChild(caja);
      }
    }

    function mostrar(texto) {
      if (!caja) {
        caja = document.createElement('div');
        caja.className = 'jnp';
        caja.setAttribute('role', 'status');
        caja.setAttribute('aria-live', 'polite');
        caja.innerHTML = ROBOT_SVG + '<span class="jnp-txt"><span>Dame un momento…</span><small></small></span>';
        document.body.appendChild(caja);
      }
      colocar();
      document.body.classList.add('jn-pensando'); // la pagina puede animar su logo solo mientras piensa
      // La frase se va escribiendo letra por letra (siempre la misma, en todos los Jefes).
      var sub = caja.querySelector('small'), frase = fraseJefe(), n = 0;
      clearInterval(giro);
      sub.textContent = '';
      giro = setInterval(function () { n++; sub.textContent = frase.slice(0, n); if (n >= frase.length) clearInterval(giro); }, 35);
    }
    function ocultar() {
      clearTimeout(espera); clearInterval(giro); espera = null;
      if (caja) { caja.remove(); caja = null; }
      if (document.body) document.body.classList.remove('jn-pensando');
    }
    function esIA(url, metodo) {
      try {
        var u = new URL(url, location.href);
        if (u.origin !== location.origin || u.pathname.indexOf('/api/') !== 0) return false;
        if (/^\/api\/(storage|check-link)(\/|$)/.test(u.pathname)) return false;
        return String(metodo || 'GET').toUpperCase() === 'POST';
      } catch (e) { return false; }
    }
    function empieza() {
      activos++;
      // Solo si tarda: una respuesta rápida no hace parpadear al robot.
      if (activos === 1 && !manual) espera = setTimeout(function () { if (activos > 0) mostrar(); }, 450);
    }
    function termina() {
      activos = Math.max(0, activos - 1);
      if (activos === 0 && !manual) ocultar();
    }
    var nuevo = function (entrada, opciones) {
      var url = typeof entrada === 'string' ? entrada : (entrada && entrada.url) || '';
      var metodo = (opciones && opciones.method) || (entrada && entrada.method);
      if (!esIA(url, metodo) || !lapidio()) return orig.apply(this, arguments);
      empieza();
      var p = orig.apply(this, arguments);
      p.then(termina, termina);
      return p;
    };
    nuevo.__jnPensando = true;
    window.fetch = nuevo;
    window.__jnPensando = {
      mostrar: function (texto) { manual = true; mostrar(texto); },
      ocultar: function () { manual = false; if (activos === 0) ocultar(); }
    };
  }

  function montar() {
    if (!document.body) return;
    montarPensando();
    ponerPreguntaDelBuscador();
    montarSugerenciasJefe();
    montarDeslizar();
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    // "<<" del encabezado: el texto viejo ("Hub de Jefes // marca") se guarda en spans ocultos
    // (otros scripts escriben en #brand-marca-label) y el círculo solo muestra "<<".
    Array.prototype.forEach.call(document.querySelectorAll('.topbar .back-link'), function (a) {
      if (!a.title) a.title = 'Hub de Jefes';
      if (!a.getAttribute('aria-label')) a.setAttribute('aria-label', 'Regresar al Hub de Jefes');
      Array.prototype.slice.call(a.childNodes).forEach(function (n) {
        if (n.nodeType === 3 && n.textContent.trim()) { var sp = document.createElement('span'); a.replaceChild(sp, n); sp.appendChild(n); }
      });
    });

    var nav = document.createElement('nav');
    nav.className = 'jn';
    nav.setAttribute('aria-label', 'Cambiar de Jefe');
    document.body.appendChild(nav);

    // Logos sin fondo: el negro se ve sobre paginas claras; sobre paginas oscuras se usa el blanco.
    var rgb = (getComputedStyle(nav).backgroundColor.match(/[0-9.]+/g) || []).map(Number);
    var claro = rgb.length >= 3 && (rgb.length < 4 || rgb[3] > 0) && (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) > 150;

    var html = '<div class="jn-list"><div class="jn-jefes" title="Mantén presionado un Jefe y deslízalo para cambiar el orden">';
    JEFES.forEach(function (j) {
      var archivo = (!claro && j.iconoOscuro) ? j.iconoOscuro : j.icono;
      var ico = archivo ? '<img src="/img/' + archivo + '.webp" alt="" loading="lazy">' : j.emoji;
      html += item(prefix + '/' + j.slug, ico, j.nombre, esActivo(j)).replace('<a class="jn-item', '<a data-slug="' + j.slug + '" class="jn-item');
    });
    html += '</div>';
    // Redes del negocio y luego Configuracion (ADN) al final de la lista, con un espacio antes.
    html += '<div class="jn-drive" hidden></div><div class="jn-spacer"></div><div class="jn-links" aria-label="Links de trabajo"></div><div class="jn-redes" aria-label="Mis redes"></div>';
    html += '</div><div class="jn-foot"><button type="button" class="jn-toggle" aria-label="Mostrar u ocultar la barra de Jefes">' +
      chevron() + '<span>Ocultar barra</span></button>' +
      '<a class="jn-pie-btn jn-pie-adn" href="' + prefix + '/adn" title="ADN del negocio" aria-label="ADN del negocio">🧬</a>' +
      '<button type="button" class="jn-pie-btn jn-pie-ayuda" title="Guía de uso" aria-label="Ver la guía de uso">?</button></div>';

    nav.innerHTML = html;
    montarRedes(nav);
    montarLinks(nav);
    montarDrive(nav);
    presionLarga(nav.querySelector('.jn-redes'));
    montarOrden(nav);

    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'jn-fab';
    fab.setAttribute('aria-label', 'Abrir Jefes');
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    var scrim = document.createElement('div');
    scrim.className = 'jn-scrim';

    document.body.appendChild(fab);
    document.body.appendChild(scrim);
    document.body.classList.add('jn-on');
    document.body.classList.toggle('jn-min', leer());

    function ajustarTop() {
      var tb = document.querySelector('.topbar');
      var h = tb ? Math.round(tb.getBoundingClientRect().height) : 0;
      if (h > 0) document.documentElement.style.setProperty('--jn-top', h + 'px');
    }
    ajustarTop();
    window.addEventListener('resize', ajustarTop);

    var tg = nav.querySelector('.jn-toggle');
    var label = tg.querySelector('span');
    function pintarLabel() { label.textContent = document.body.classList.contains('jn-min') ? 'Mostrar nombres' : 'Ocultar barra'; }
    pintarLabel();
    tg.addEventListener('click', function () {
      document.body.classList.add('jn-anim');
      var min = !document.body.classList.contains('jn-min');
      document.body.classList.toggle('jn-min', min);
      guardar(min);
      pintarLabel();
    });

    // El ? está en todos los Jefes (junto al ADN). Si la pantalla tiene guía, la abre; si no, avisa que aún no la tiene.
    var ayuda = nav.querySelector('.jn-pie-ayuda');
    function sinGuia() {
      if (document.getElementById('jn-singuia')) return;
      var o = document.createElement('div');
      o.id = 'jn-singuia';
      o.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;';
      o.innerHTML = '<div style="background:#fff;color:#111;border-radius:16px;padding:18px 20px;max-width:360px;font:400 14px/1.5 Inter,system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.3)">' +
        '<h4 style="margin:0 0 6px;font:700 16px/1.25 Sora,Inter,system-ui,sans-serif">Todavía no hay guía en esta pantalla</h4>' +
        '<p style="margin:0 0 14px">Este Jefe aún no tiene su recorrido. Mientras tanto, pregúntale a tu Jefe en el chat.</p>' +
        '<button type="button" style="border:0;border-radius:9px;padding:9px 16px;font:700 13px Inter,sans-serif;background:#B8F725;color:#111;cursor:pointer">Entendido</button></div>';
      o.addEventListener('click', function (e) { if (e.target === o || e.target.tagName === 'BUTTON') o.remove(); });
      document.body.appendChild(o);
    }
    // Doble clic al "?" apaga (o vuelve a encender) la guía automática: ya no se abre sola en ningún Jefe.
    // Un clic solo abre la guía a mano; se espera un instante para no abrirla en el primer clic del doble.
    var ayudaT = null;
    function guiaApagada() { try { return localStorage.getItem('gj_auto_off') === '1'; } catch (e) { return false; } }
    function pintarAyuda() {
      var off = guiaApagada();
      ayuda.classList.toggle('jn-off', off);
      ayuda.title = off ? 'Guía apagada: no se abre sola. Doble clic para encenderla' : 'Guía de uso. Doble clic para apagar la guía automática';
    }
    if (ayuda) {
      pintarAyuda();
      ayuda.addEventListener('click', function () {
        clearTimeout(ayudaT);
        ayudaT = setTimeout(function () {
          if (window.GuiaJefe && window.GuiaJefe.tiene && window.GuiaJefe.tiene()) window.GuiaJefe.ayuda();
          else sinGuia();
        }, 260);
      });
      ayuda.addEventListener('dblclick', function () {
        clearTimeout(ayudaT); ayudaT = null;
        try { localStorage.setItem('gj_auto_off', guiaApagada() ? '0' : '1'); } catch (e) {}
        pintarAyuda();
      });
    }

    function abrir(v) { document.body.classList.add('jn-anim'); document.body.classList.toggle('jn-open', v); }
    fab.addEventListener('click', function () { abrir(true); });
    scrim.addEventListener('click', function () { abrir(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') abrir(false); });

    // Tooltip de la barra colapsada: se alinea con la fila sobre la que esta el mouse.
    nav.addEventListener('mouseover', function (e) {
      var a = e.target.closest && e.target.closest('.jn-item');
      if (a) a.style.setProperty('--jn-tip-top', a.getBoundingClientRect().top + 'px');
    });

    // Hubs creados desde /hubs: solo se muestran los Jefes que ese hub tiene activos.
    if (tenant && ['rancho-seco', 'rim', 'optica-one'].indexOf(tenant) < 0) {
      fetch('/api/storage/' + encodeURIComponent('hubs:registro'), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
        var v = d && d.value; if (typeof v === 'string') v = JSON.parse(v);
        var h = ((v && v.hubs) || []).filter(function (x) { return x.slug === tenant; })[0];
        if (!h || !Array.isArray(h.jefes)) return;
        nav.querySelectorAll('.jn-item').forEach(function (a) {
          var slug = (a.getAttribute('href') || '').split('/').pop();
          if (slug.indexOf('jefe-') === 0 && h.jefes.indexOf(slug) < 0) a.style.display = 'none';
        });
      }).catch(function () {});
    }

    var activo = nav.querySelector('.is-active');
    if (activo && activo.scrollIntoView) activo.scrollIntoView({ block: 'nearest' });

    // Aviso de tope de tokens (js/saldo.js): solo aparece si el hub va arriba del 90% o ya llegó al tope.
    var sc = document.createElement('script');
    sc.src = '/js/saldo.js';
    sc.onload = function () { if (window.__saldo) window.__saldo.montarEnJefe(tenant || 'jefeshub'); };
    document.head.appendChild(sc);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
