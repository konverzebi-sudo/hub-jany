/* Nube de archivos del Jefe de Anuncios (y de quien la use): el cliente arrastra sus archivos en la plataforma,
   se suben a SU Google Drive (carpeta «Hub de Jefes») y desde aquí mismo los puede ver y descargar.
   No hay servidor de por medio: la conexión es directa del navegador a Google con permiso drive.file
   (la app solo ve los archivos que ella misma sube). El ID de cliente de Google es público (no es secreto).
   Configuración: window.JH_GOOGLE_CLIENT_ID (se pone una vez para toda la plataforma). */
(function () {
  var SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var CARPETA = 'Hub de Jefes';
  // ID de cliente de Google (OAuth, tipo "Aplicación web"). Se pega aquí una sola vez para toda la plataforma.
  var GOOGLE_CLIENT_ID_PUBLICO = '67534127909-vvvqc9qq6df7l2lomd5102uau6cai2oj.apps.googleusercontent.com';
  var token = null, tokenVence = 0;
  // Se anota en este navegador cuando la persona ya conectó su Drive alguna vez (así se puede reconectar sola al producir).
  var MARCA_CONECTO = 'jh-nube-conecto';
  // El permiso de Google dura ~1 hora. Se guarda en este navegador para no volver a pedirlo en cada subida ni al
  // recargar la página o cambiar de Jefe. También se recuerda la cuenta, para que Google no pregunte cuál usar.
  var LLAVE_SESION = 'jh-nube-sesion', LLAVE_CUENTA = 'jh-nube-cuenta';
  try {
    var guardada = JSON.parse(localStorage.getItem(LLAVE_SESION) || 'null');
    if (guardada && guardada.t && Date.now() < guardada.v) { token = guardada.t; tokenVence = guardada.v; }
  } catch (e) {}
  function guardarSesion() { try { localStorage.setItem(LLAVE_SESION, JSON.stringify({ t: token, v: tokenVence })); } catch (e) {} }
  function olvidarSesion() { token = null; try { localStorage.removeItem(LLAVE_SESION); } catch (e) {} }
  function cuentaGuardada() { try { return localStorage.getItem(LLAVE_CUENTA) || ''; } catch (e) { return ''; } }
  // Anota el correo de la cuenta de Drive (solo en este navegador) para usarlo como pista la próxima vez.
  function recordarCuenta() {
    fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { var c = j && j.user && j.user.emailAddress; if (c) try { localStorage.setItem(LLAVE_CUENTA, c); } catch (e) {} })
      .catch(function () {});
  }

  function config() { return (window.JH_GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID_PUBLICO || '').trim(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tamano(b) { b = Number(b) || 0; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB'; return (b / 1073741824).toFixed(2) + ' GB'; }

  // Carga el script de Google (Identity Services) una sola vez.
  function cargarGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (cargarGis.p) return cargarGis.p;
    cargarGis.p = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('gis')); };
      document.head.appendChild(s);
    });
    return cargarGis.p;
  }

  // Pide permiso para subir/ver archivos en la cuenta de Google del cliente (debe venir de un clic).
  // Traduce el motivo de un fallo de Google a un mensaje que la persona pueda resolver.
  function motivo(e) {
    var c = String((e && e.message) || e || '');
    if (/popup_closed|cerrad|cancelado/i.test(c)) return 'Cerraste la ventana de Google antes de dar permiso. Pulsa de nuevo y termina el proceso.';
    if (/popup_failed|bloque|sin respuesta/i.test(c)) return 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes para este sitio y pulsa de nuevo.';
    if (/access_denied|denied/i.test(c)) return 'Google no dio permiso. Revisa que tu cuenta esté autorizada en la configuración de la app.';
    if (/idpiframe|origin|redirect|invalid/i.test(c)) return 'Google no reconoce este sitio. Avisa para revisar la configuración de la app en Google.';
    return 'No se conectó tu Google Drive (' + (c || 'sin detalle') + '). Intenta de nuevo.';
  }
  function conectar() {
    if (tokenOk()) return Promise.resolve(token);
    if (conectar.p) return conectar.p;
    conectar.p = cargarGis().then(function () {
      return new Promise(function (res, rej) {
        var cli = google.accounts.oauth2.initTokenClient({
          client_id: config(), scope: SCOPE, callback: function (r) {
            if (r && r.access_token) {
              token = r.access_token; tokenVence = Date.now() + (Number(r.expires_in) || 3000) * 1000 - 60000;
              try { localStorage.setItem(MARCA_CONECTO, '1'); } catch (e) {}
              guardarSesion();
              if (!cuentaGuardada()) recordarCuenta();
              res(token);
            }
            else rej(new Error((r && r.error) || 'sin permiso'));
          }, error_callback: function (e) { rej(new Error((e && e.type) || 'cancelado')); }
        });
        var pista = cuentaGuardada();
        cli.requestAccessToken(pista ? { prompt: '', login_hint: pista } : { prompt: '' });
        // Si el navegador bloqueó la ventanita de Google (no vino de un clic) o se cerró sin contestar, no se queda
        // esperando para siempre: se avisa para pedir el clic.
        setTimeout(function () { rej(new Error('popup sin respuesta')); }, 45000);
      });
    });
    conectar.p.then(function () { conectar.p = null; }, function () { conectar.p = null; });
    return conectar.p;
  }
  function tokenOk() { return token && Date.now() < tokenVence; }

  function api(url, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {});
    return fetch(url, opts).then(function (r) {
      if (r.status === 401) { olvidarSesion(); throw new Error('sesion'); }
      if (!r.ok) throw new Error('drive ' + r.status);
      return r;
    });
  }

  // Las 6 carpetas dentro de «Hub de Jefes». Mis referencias: fotos propias que la IA usa tal cual
  // (tú, tu producto, tu equipo). Referencias de estilo: trabajos de otros cuyo estilo se quiere imitar.
  var CARPETAS = {
    material: ['Material crudo'],
    campana: ['Anuncios (Campañas)'],
    contenido: ['Contenido'],
    ia: ['Creaciones IA sin usar'],
    misref: ['Mis referencias'],
    estilo: ['Referencias de estilo']
  };
  var cacheCarpetas = {};

  // Busca una carpeta por nombre dentro de otra (padreId; sin padre = Mi unidad). Si no existe, la crea.
  function buscarOCrear(nombre, padreId) {
    var padre = padreId || 'root', clave = padre + '/' + nombre;
    if (cacheCarpetas[clave]) return Promise.resolve(cacheCarpetas[clave]);
    var q = "name='" + nombre.replace(/'/g, "\\'") + "' and mimeType='application/vnd.google-apps.folder' and trashed=false and '" + padre + "' in parents";
    return api('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&fields=files(id)').then(function (r) { return r.json(); }).then(function (d) {
      if (d.files && d.files[0]) return d.files[0].id;
      return api('https://www.googleapis.com/drive/v3/files?fields=id', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nombre, mimeType: 'application/vnd.google-apps.folder', parents: [padre] })
      }).then(function (r) { return r.json(); }).then(function (f) { return f.id; });
    }).then(function (id) { cacheCarpetas[clave] = id; return id; });
  }

  // Carpeta de una ruta (p. ej. ['Contenido']) dentro de «Hub de Jefes».
  // Cada hub (marca) tiene su propia carpeta raíz, aunque varios usen el mismo Gmail: jefeshub = «Hub de Jefes»,
  // los demás = «Hub de Jefes - <hub>». Así el material de una marca nunca se mezcla con el de otra.
  function nombreRaiz() { var h = hubActual(); return h && h !== 'jefeshub' ? CARPETA + ' - ' + h : CARPETA; }
  function carpeta(ruta) {
    return buscarOCrear(nombreRaiz(), null).then(function (raiz) {
      // Se recuerda el id de «Hub de Jefes» para que el link fijo de la barra abra esa carpeta.
      try { localStorage.setItem('jh-nube-raiz:' + hubActual(), raiz); } catch (e) {}
      return (ruta || []).reduce(function (p, nombre) {
        return p.then(function (id) { return buscarOCrear(nombre, id); });
      }, Promise.resolve(raiz));
    });
  }

  // ── Carpeta anterior: antes todos los hubs guardaban en «Hub de Jefes». Aquí se leen (sin crear nada) y se pasan,
  // uno por uno, a la carpeta propia del hub. El id del archivo no cambia, así que sus links siguen funcionando.
  function buscarSolo(nombre, padreId) {
    var q = "name='" + nombre.replace(/'/g, "\\'") + "' and mimeType='application/vnd.google-apps.folder' and trashed=false and '" + (padreId || 'root') + "' in parents";
    return api('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&fields=files(id)').then(function (r) { return r.json(); }).then(function (d) { return d.files && d.files[0] ? d.files[0].id : null; });
  }
  function carpetaVieja(ruta) {
    return (ruta || []).reduce(function (p, nombre) { return p.then(function (id) { return id ? buscarSolo(nombre, id) : null; }); }, buscarSolo(CARPETA, null));
  }
  function listarViejos(ruta) {
    if (hubActual() === 'jefeshub') return Promise.resolve({ id: null, archivos: [] }); // el hub de Jany ya usa «Hub de Jefes»
    return carpetaVieja(ruta).then(function (id) {
      if (!id) return { id: null, archivos: [] };
      var q = "'" + id + "' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'";
      return api('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&orderBy=modifiedTime desc&pageSize=200&fields=files(id,name,mimeType,size,thumbnailLink)').then(function (r) { return r.json(); }).then(function (d) { return { id: id, archivos: d.files || [] }; });
    });
  }
  function moverA(fileId, viejoId, ruta) {
    return carpeta(ruta).then(function (nuevo) {
      return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?addParents=' + encodeURIComponent(nuevo) + '&removeParents=' + encodeURIComponent(viejoId) + '&fields=id', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    });
  }

  function listar(ruta) {
    return carpeta(ruta || CARPETAS.campana).then(function (id) {
      var q = "'" + id + "' in parents and trashed=false";
      return api('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&orderBy=modifiedTime desc&pageSize=200&fields=files(id,name,mimeType,size,modifiedTime,thumbnailLink,md5Checksum)').then(function (r) { return r.json(); });
    }).then(function (d) { return d.files || []; });
  }

  // Sube un archivo a la carpeta de la ruta (por defecto, Anuncios). Reanudable: un solo PUT con el archivo completo (ya sirve hasta varios GB).
  function subir(file, nombre, ruta) {
    return carpeta(ruta || CARPETAS.campana).then(function (id) {
      var meta = { name: nombre || file.name, parents: [id] };
      return api('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': file.type || 'application/octet-stream', 'X-Upload-Content-Length': String(file.size) },
        body: JSON.stringify(meta)
      }).then(function (r) {
        var url = r.headers.get('Location');
        return fetch(url, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
      }).then(function (r) { if (!r.ok) throw new Error('subida ' + r.status); return r.json(); });
    });
  }

  // Manda un archivo a la papelera del Drive del cliente (se puede recuperar ahí unos 30 días).
  function eliminar(id) {
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=id', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true })
    }).then(function (r) { return r.json(); });
  }
  function linkDe(id) { return 'https://drive.google.com/file/d/' + id + '/view'; }

  // Hub de la página (para leer sus posts): el de la URL, o ?cliente=, o jefeshub.
  function hubActual() {
    try { if (typeof CLIENTE_ID !== 'undefined' && CLIENTE_ID) return CLIENTE_ID; } catch (e) {}
    var b = location.pathname.split('/').filter(Boolean);
    if (b.length > 1) return b[0];
    return new URLSearchParams(location.search).get('cliente') || 'jefeshub';
  }
  var CAMPOS_POST = ['linkPub', 'linkFinal', 'linkArchivo', 'linkVirgen'];
  function leerJSON(k) { return window.storage.get(k).then(function (r) { return r && r.value ? JSON.parse(r.value) : null; }).catch(function () { return null; }); }
  // ¿En qué posts (Contenido e Historias) y anuncios se usa este archivo? Se busca su id en los links guardados.
  function usosDe(id) {
    if (!window.storage) return Promise.resolve([]);
    var hub = hubActual(), usos = [];
    var tiene = function (u) { return typeof u === 'string' && u.indexOf(id) >= 0; };
    return Promise.all([leerJSON(hub + ':agente-contenido'), leerJSON(hub + ':agente-anuncios')]).then(function (r) {
      var cont = r[0] || {}, anun = Array.isArray(r[1]) ? r[1] : [];
      [['contenido', 'Contenido'], ['historias', 'Historias']].forEach(function (t) {
        (Array.isArray(cont[t[0]]) ? cont[t[0]] : []).forEach(function (p) {
          if (p && CAMPOS_POST.some(function (c) { return tiene(p[c]); })) usos.push({ donde: t[1], titulo: p.gancho || 'Sin título' });
        });
      });
      anun.forEach(function (c) {
        if (!c) return;
        var ls = (Array.isArray(c.links) ? c.links : []).map(function (l) { return l && l.url; }).concat(c.link_archivo_final);
        if (ls.some(tiene)) usos.push({ donde: 'Campañas', titulo: c.titulo || 'Sin título' });
      });
      return usos;
    });
  }
  // Igual que usosDe pero para muchos archivos a la vez (lee el storage una sola vez): { idArchivo: [ {donde, titulo} ] }.
  function mapaUsos(ids) {
    var mapa = {};
    if (!window.storage || !ids.length) return Promise.resolve(mapa);
    var hub = hubActual();
    return Promise.all([leerJSON(hub + ':agente-contenido'), leerJSON(hub + ':agente-anuncios')]).then(function (r) {
      var cont = r[0] || {}, anun = Array.isArray(r[1]) ? r[1] : [];
      var poner = function (links, donde, titulo) {
        ids.forEach(function (id) {
          if (links.some(function (u) { return typeof u === 'string' && u.indexOf(id) >= 0; })) (mapa[id] = mapa[id] || []).push({ donde: donde, titulo: titulo });
        });
      };
      [['contenido', 'Contenido'], ['historias', 'Historias']].forEach(function (t) {
        (Array.isArray(cont[t[0]]) ? cont[t[0]] : []).forEach(function (p) { if (p) poner(CAMPOS_POST.map(function (c) { return p[c]; }), t[1], p.gancho || 'Sin título'); });
      });
      anun.forEach(function (c) {
        if (c) poner((Array.isArray(c.links) ? c.links : []).map(function (l) { return l && l.url; }).concat(c.link_archivo_final), 'Campañas', c.titulo || 'Sin título');
      });
      return mapa;
    }).catch(function () { return mapa; });
  }
  // Pastilla negra abajo de la miniatura con el nombre del anuncio (o post) que usa el archivo.
  function ponerUsos(fs, cont, attr) {
    return mapaUsos(fs.map(function (f) { return f.id; })).then(function (mapa) {
      fs.forEach(function (f) {
        var us = mapa[f.id]; if (!us || !us.length) return;
        // Si está en una campaña (anuncio), la pastilla sale verde y muestra primero esa campaña; si solo está en posts, negra.
        us = us.slice().sort(function (a, b) { return (b.donde === 'Campañas') - (a.donde === 'Campañas'); });
        var card = cont.querySelector('.nube-ex-card[' + attr + '="' + f.id + '"]'), th = card && card.querySelector('.nube-ex-th');
        if (!th || th.querySelector('.nube-ex-uso')) return;
        var b = document.createElement('span'); b.className = 'nube-ex-uso' + (us[0].donde === 'Campañas' ? ' nube-ex-uso-camp' : '');
        b.textContent = us[0].titulo + (us.length > 1 ? ' +' + (us.length - 1) : '');
        b.title = us.map(function (u) { return u.donde + ': ' + u.titulo; }).join('\n');
        th.appendChild(b);
      });
    });
  }
  // Cambia en todos los posts y anuncios el link del archivo viejo por el del nuevo (para que ninguno quede vacío).
  function reemplazarEnPosts(viejo, nuevo) {
    if (!window.storage) return Promise.resolve(0);
    var hub = hubActual(), n = 0, nuevoLink = linkDe(nuevo);
    var cambia = function (u) { return (typeof u === 'string' && u.indexOf(viejo) >= 0) ? (n++, nuevoLink) : u; };
    return Promise.all([leerJSON(hub + ':agente-contenido'), leerJSON(hub + ':agente-anuncios')]).then(function (r) {
      var cont = r[0], anun = r[1], tareas = [], antes;
      if (cont) {
        antes = n;
        ['contenido', 'historias'].forEach(function (t) {
          (Array.isArray(cont[t]) ? cont[t] : []).forEach(function (p) { if (p) CAMPOS_POST.forEach(function (c) { p[c] = cambia(p[c]); }); });
        });
        if (n > antes) tareas.push(window.storage.set(hub + ':agente-contenido', JSON.stringify(cont)).catch(function () {}));
      }
      if (Array.isArray(anun)) {
        antes = n;
        anun.forEach(function (c) {
          if (!c) return;
          if (Array.isArray(c.links)) c.links.forEach(function (l) { if (l) l.url = cambia(l.url); });
          c.link_archivo_final = cambia(c.link_archivo_final);
        });
        if (n > antes) tareas.push(window.storage.set(hub + ':agente-anuncios', JSON.stringify(anun)).catch(function () {}));
      }
      return Promise.all(tareas).then(function () { return n; });
    });
  }

  // Orden de las carpetas que cada quien acomoda arrastrando (se recuerda en este navegador).
  var LLAVE_ORDEN = 'jh-nube-orden-carpetas';
  var AREAS_BASE = [
    { k: 'material', t: 'Material crudo', ruta: CARPETAS.material },
    { k: 'campana', t: 'Anuncios (Campañas)', ruta: CARPETAS.campana },
    { k: 'contenido', t: 'Contenido', ruta: CARPETAS.contenido },
    { k: 'ia', t: 'Creaciones IA sin usar', ruta: CARPETAS.ia },
    { k: 'misref', t: 'Mis referencias', ruta: CARPETAS.misref },
    { k: 'estilo', t: 'Referencias de estilo', ruta: CARPETAS.estilo }
  ];
  function areasOrdenadas() {
    var orden = []; try { orden = JSON.parse(localStorage.getItem(LLAVE_ORDEN) || '[]'); } catch (e) {}
    var pos = function (k) { var i = orden.indexOf(k); return i < 0 ? 99 : i; };
    return AREAS_BASE.slice().sort(function (a, b) { return pos(a.k) - pos(b.k) || AREAS_BASE.indexOf(a) - AREAS_BASE.indexOf(b); });
  }
  function guardarOrden(keys) { try { localStorage.setItem(LLAVE_ORDEN, JSON.stringify(keys)); } catch (e) {} }
  // Hace que una fila de pastillas (con data-k) se pueda acomodar arrastrando (mouse o dedo).
  function hacerAcomodable(fila, alCambiar) {
    var arrastrado = null;
    fila.querySelectorAll('[data-k]').forEach(function (b) {
      b.draggable = true;
      b.addEventListener('dragstart', function (e) { arrastrado = b; b.classList.add('nube-moviendo'); try { e.dataTransfer.setData('text/plain', b.dataset.k); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
      b.addEventListener('dragend', function () { if (arrastrado) arrastrado.classList.remove('nube-moviendo'); arrastrado = null; alCambiar(Array.prototype.map.call(fila.querySelectorAll('[data-k]'), function (x) { return x.dataset.k; })); });
      b.addEventListener('dragover', function (e) {
        if (!arrastrado || arrastrado === b) return; e.preventDefault();
        var r = b.getBoundingClientRect(), antes = (e.clientX - r.left) < r.width / 2;
        fila.insertBefore(arrastrado, antes ? b : b.nextSibling);
      });
      // En celular: mantener presionado y deslizar.
      var tId = null, tocando = false;
      b.addEventListener('touchstart', function () { tId = setTimeout(function () { tocando = true; arrastrado = b; b.classList.add('nube-moviendo'); }, 350); }, { passive: true });
      b.addEventListener('touchmove', function (e) {
        if (!tocando) { clearTimeout(tId); return; }
        e.preventDefault();
        var t = e.touches[0], otro = document.elementFromPoint(t.clientX, t.clientY);
        otro = otro && otro.closest('[data-k]');
        if (otro && otro !== b && otro.parentNode === fila) { var r = otro.getBoundingClientRect(); fila.insertBefore(b, (t.clientX - r.left) < r.width / 2 ? otro : otro.nextSibling); }
      }, { passive: false });
      b.addEventListener('touchend', function (e) {
        clearTimeout(tId);
        if (tocando) { e.preventDefault(); tocando = false; b.classList.remove('nube-moviendo'); arrastrado = null; alCambiar(Array.prototype.map.call(fila.querySelectorAll('[data-k]'), function (x) { return x.dataset.k; })); }
      });
    });
  }
  // Miniatura de Google (más grande que la de 220 px que trae por defecto).
  function miniGrande(f, px) { return f && f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s' + (px || 600)) : ''; }

  // Cambia el nombre de un archivo en el Drive del cliente (solo archivos que subió la app).
  function renombrar(id, nombre) {
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=id,name', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nombre })
    }).then(function (r) { return r.json(); });
  }
  // Extensión del archivo (.jpg, .mp4…), para conservarla al renombrarlo.
  function extension(n) { var m = /\.[A-Za-z0-9]{1,6}$/.exec(String(n || '')); return m ? m[0] : ''; }
  // Nombre que debe tener el archivo número i del anuncio: "<título>", "<título> (2)", … más su extensión.
  function nombreDeseado(i, base, original) {
    base = String(base || '').trim();
    return base + (i > 0 ? ' (' + (i + 1) + ')' : '') + extension(original);
  }
  // Cambio de una sola vez: los archivos viejos toman el nombre nuevo y el viejo queda entre paréntesis para ubicarlos.
  // Ej.: "Ca_Capacitación_RSC_01 (antes: CAP3_002_ A_HUB_A-002)". Resuelve true si hubo permiso, false si no.
  function migrar(archivos, base, alTerminar) {
    if (!tokenOk() || !base || !Array.isArray(archivos)) return Promise.resolve(false);
    return archivos.reduce(function (p, f, i) {
      return p.then(function () {
        if (!f || !f.id) return;
        var viejo = String(f.nombre || '').replace(/\.[A-Za-z0-9]{1,6}$/, '');
        var nuevo = String(base).trim() + (i > 0 ? ' (' + (i + 1) + ')' : '') + ' (antes: ' + viejo + ')' + extension(f.nombre);
        return renombrar(f.id, nuevo).then(function () { f.nombre = nuevo; }).catch(function () {});
      });
    }, Promise.resolve()).then(function () { if (alTerminar) alTerminar(); return true; });
  }
  function conectadoAhora() { return !!tokenOk(); }
  // ¿Ya conectó su Drive alguna vez en este navegador? (aunque el permiso de la hora ya haya vencido)
  function yaConecto() { try { return localStorage.getItem(MARCA_CONECTO) === '1'; } catch (e) { return false; } }
  // Si ya conectó antes y el permiso venció, lo renueva aprovechando un clic (la ventanita de Google se abre
  // y se cierra sola). Así, al arrastrar un archivo después, se guarda sin pedir nada.
  function renovarSiHaceFalta() { if (config() && yaConecto() && !tokenOk()) conectar().catch(function () {}); }

  // Imágenes de una carpeta, reducidas a JPG (lado máx. 768) para mandarlas a la IA: [{ mediaType, data }].
  function reducir(blob) {
    return new Promise(function (res) {
      var u = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        res({ mediaType: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.8).split(',')[1] });
      };
      img.onerror = function () { URL.revokeObjectURL(u); res(null); };
      img.src = u;
    });
  }
  function imagenesDe(ruta, max) {
    return listar(ruta).then(function (fs) {
      var imgs = fs.filter(function (f) { return /^image\/(png|jpe?g|webp)$/.test(f.mimeType || ''); }).slice(0, max || 3);
      return Promise.all(imgs.map(function (f) {
        return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id) + '?alt=media')
          .then(function (r) { return r.blob(); }).then(reducir).catch(function () { return null; });
      }));
    }).then(function (l) { return l.filter(Boolean); });
  }

  // Referencias para crear imágenes (carruseles, posts): «Referencias de estilo» (hasta 3) y «Mis referencias» (1).
  // Si la persona ya conectó su Drive antes en este navegador y ahorita no hay sesión, reconecta sola: llámala al
  // principio de un clic (antes de cualquier await). Si no hay Drive o algo falla, regresa listas vacías y no estorba.
  function referenciasParaImagen(nEstilo, nMias) {
    var vacio = { estilo: [], mias: [] };
    var yaConecto = false;
    try { yaConecto = localStorage.getItem(MARCA_CONECTO) === '1'; } catch (e) {}
    if (!config() || (!tokenOk() && !yaConecto)) return Promise.resolve(vacio);
    var listo = tokenOk() ? Promise.resolve() : conectar();
    return listo.then(function () {
      var ne = nEstilo == null ? 3 : nEstilo, nm = nMias == null ? 1 : nMias;
      return Promise.all([ne ? imagenesDe(CARPETAS.estilo, ne) : [], nm ? imagenesDe(CARPETAS.misref, nm) : []]);
    }).then(function (r) { return { estilo: r[0], mias: r[1] }; }).catch(function () { return vacio; });
  }

  function descargar(f) {
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.id) + '?alt=media').then(function (r) { return r.blob(); })
      .then(function (b) {
        var u = URL.createObjectURL(b);
        var a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 20000);
      });
  }

  // Trae un archivo del Drive del cliente como blob (para compartirlo o bajarlo sin abrir Drive).
  // Portada de un archivo de TU Drive (sirve aunque el archivo sea privado). Solo si ya hay sesión abierta; si no, devuelve ''.
  function miniaturaDe(id) {
    if (!tokenOk()) return Promise.resolve('');
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=thumbnailLink')
      .then(function (r) { return r.json(); })
      .then(function (f) { return f && f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s640') : ''; })
      .catch(function () { return ''; });
  }
  // ¿El archivo de Drive es un video? (true / false; null si no se pudo saber)
  function esVideoDe(id) {
    if (!tokenOk()) return Promise.resolve(null);
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=mimeType')
      .then(function (r) { return r.json(); })
      .then(function (f) { return f && f.mimeType ? /^video\//.test(f.mimeType) : null; })
      .catch(function () { return null; });
  }
  function bajarBlob(id) {
    return api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media').then(function (r) { return r.blob(); });
  }

  function montar(host, opts) {
    if (!host || host.__nube) return;
    host.__nube = true;
    var o = opts || {};
    host.innerHTML =
      '<div class="nube">' +
        '<div class="nube-conectar" hidden><button type="button" class="nube-btn nube-prim" data-nube="conectar">Conectar mi Google Drive</button>' +
          '<small>Tus archivos se guardan en tu propio Drive, en la carpeta «' + nombreRaiz() + '».</small></div>' +
        '<div class="nube-zona" tabindex="0" hidden>' +
          '<div>Arrastra aquí tus archivos o <button type="button" class="nube-link" data-nube="elegir">elígelos</button></div>' +
          '<small>Se suben a tu Google Drive y desde aquí los puedes ver y descargar.</small>' +
          '<input type="file" multiple hidden data-nube="archivo"></div>' +
        '<div class="nube-migrar" hidden><button type="button" class="nube-btn nube-prim" data-nube="migrar">Poner el nombre nuevo a estos archivos</button>' +
          '<small>Se hace una sola vez. El nombre viejo queda entre paréntesis para ubicarlos.</small></div>' +
        '<div class="nube-estado" role="status" aria-live="polite"></div>' +
        '<ul class="nube-lista" hidden></ul>' +
      '</div>';
    var $ = function (s) { return host.querySelector(s); };
    var conec = $('.nube-conectar'), zona = $('.nube-zona'), lista = $('.nube-lista'), estado = $('.nube-estado');
    function aviso(t) { estado.textContent = t || ''; }

    function mostrarConectado() {
      conec.hidden = true; zona.hidden = false;
      var mg = host.querySelector('.nube-migrar');
      if (mg) mg.hidden = !(o.migrar && o.archivos && o.archivos.length);
      return refrescar();
    }
    function refrescar() {
      aviso('Cargando tus archivos…');
      return listar().then(function (fs) {
        lista.hidden = false;
        lista.innerHTML = fs.length ? fs.map(function (f) {
          return '<li><span class="nube-nom">' + esc(f.name) + '</span><small>' + tamano(f.size) + '</small>' +
            '<button type="button" class="nube-link" data-nube="bajar" data-id="' + esc(f.id) + '" data-nom="' + esc(f.name) + '">Descargar</button></li>';
        }).join('') : '<li class="nube-vacio">Todavía no hay archivos. Arrastra el primero.</li>';
        aviso('');
      }).catch(function (e) { aviso(e.message === 'sesion' ? 'Tu permiso de Google venció. Vuelve a conectar tu Drive.' : 'No pude cargar tus archivos. Intenta de nuevo.'); if (e.message === 'sesion') { zona.hidden = true; conec.hidden = false; } });
    }
    function subirVarios(files) {
      var lis = Array.prototype.slice.call(files || []);
      if (!lis.length) return;
      var i = 0;
      (function siguiente() {
        if (i >= lis.length) { aviso('✅ Listo: ' + lis.length + (lis.length === 1 ? ' archivo subido.' : ' archivos subidos.')); refrescar(); return; }
        aviso('Subiendo ' + (i + 1) + ' de ' + lis.length + ': ' + lis[i].name + '…');
        // el archivo nuevo ya toma el nombre del anuncio (y se guarda en el anuncio para renombrarlo después)
        var idx = (o.archivos ? o.archivos.length : 0);
        var nombre = o.nombre ? nombreDeseado(idx, o.nombre, lis[i].name) : lis[i].name;
        subir(lis[i], nombre).then(function (f) {
          if (o.onSubido) o.onSubido({ id: f.id, nombre: f.name || nombre });
          i++; siguiente();
        }).catch(function (e) {
          aviso(e.message === 'sesion' ? 'Tu permiso de Google venció. Vuelve a conectar tu Drive.' : 'No se pudo subir ' + lis[i].name + '. Intenta de nuevo.');
          if (e.message === 'sesion') { zona.hidden = true; conec.hidden = false; }
        });
      })();
    }

    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-nube]'); if (!b) return;
      var acc = b.dataset.nube;
      if (acc === 'conectar') {
        if (!config()) { aviso('Falta configurar Google: pon el ID de cliente en JH_GOOGLE_CLIENT_ID.'); return; }
        aviso('Abriendo Google…');
        conectar().then(mostrarConectado).catch(function (e) { aviso(motivo(e)); });
      }
      if (acc === 'elegir') $('input[type=file]').click();
      if (acc === 'migrar') {
        aviso('Poniendo el nombre nuevo…');
        migrar(o.archivos, o.nombre, function () { if (o.onMigrado) o.onMigrado(); var mg = $('.nube-migrar'); if (mg) mg.hidden = true; refrescar(); })
          .catch(function () { aviso('No pude cambiar los nombres. Intenta de nuevo.'); });
      }
      if (acc === 'bajar') { aviso('Descargando…'); descargar({ id: b.dataset.id, name: b.dataset.nom }).then(function () { aviso(''); }).catch(function () { aviso('No pude descargar ese archivo.'); }); }
    });
    var inp = $('input[type=file]');
    inp.addEventListener('change', function () { var f = inp.files; inp.value = ''; subirVarios(f); });
    zona.addEventListener('dragover', function (e) { e.preventDefault(); zona.classList.add('arrastrando'); });
    zona.addEventListener('dragleave', function () { zona.classList.remove('arrastrando'); });
    zona.addEventListener('drop', function (e) { e.preventDefault(); zona.classList.remove('arrastrando'); subirVarios(e.dataTransfer.files); });

    // Estado inicial: sin permiso todavía → botón de conectar.
    if (!config()) { conec.hidden = false; aviso('La nube aún no está configurada en la plataforma.'); return; }
    conec.hidden = false;
    if (tokenOk()) mostrarConectado();
  }

  // Explorador «Mis archivos»: las carpetas de «Hub de Jefes» (se acomodan arrastrando) y sus archivos en tarjetas,
  // con Descargar y Eliminar. Los repetidos (misma huella del archivo) se marcan para que se puedan limpiar; al eliminar
  // se avisa en qué posts se usa y se puede cambiar por otra imagen para que ningún post quede vacío.
  function ponerCssExplorador() {
    if (document.getElementById('nube-ex-css')) return;
    var s = document.createElement('style'); s.id = 'nube-ex-css';
    s.textContent =
      '.nube-ex-tab{cursor:grab}.nube-ex-tab.nube-moviendo{opacity:.45;cursor:grabbing}' +
      '.nube-ex-ayuda{font:500 12.5px Barlow,sans-serif;color:#5D6055;margin:-6px 0 12px}' +
      '.nube-ex-vieja{margin-top:28px;padding-top:18px;border-top:1.5px dashed #CFD2C4}.nube-ex-vt{font:800 17px "Inter Tight",sans-serif;margin:0 0 6px}.nube-ex-vtodos{margin:0 0 14px;display:flex;flex-wrap:wrap;gap:8px}.nube-ex-vpropio{background:#C9F507!important;border-color:#C9F507!important}' +
      '.nube-ex-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px}' +
      '@media (max-width:560px){.nube-ex-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.nube-ex-acc{flex-direction:column}}' +
      '.nube-ex-card{background:#fff;border-radius:22px;padding:8px;box-shadow:0 2px 10px rgba(15,14,12,.08);display:flex;flex-direction:column;gap:8px;position:relative}' +
      '.nube-ex-th{position:relative;aspect-ratio:4/5;border-radius:16px;overflow:hidden;background:#F6F7F1;display:flex;align-items:center;justify-content:center}' +
      '.nube-ex-th img,.nube-ex-th video{width:100%;height:100%;object-fit:cover;display:block}' +
      '.nube-ex-th video{object-fit:contain;background:#0F0E0C}' +
      '.nube-ex-play{position:absolute;inset:0;margin:auto;width:64px;height:64px;border-radius:50%;border:0;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;display:flex;align-items:center;justify-content:center}' +
      '.nube-ex-play::before{content:"";border-left:18px solid #0F0E0C;border-top:11px solid transparent;border-bottom:11px solid transparent;margin-left:5px}' +
      '.nube-ex-doc{font-size:40px}' +
      '.nube-ex-uso{position:absolute;right:8px;bottom:8px;max-width:calc(100% - 16px);box-sizing:border-box;background:#0F0E0C;color:#fff;font:700 12px Barlow,sans-serif;text-transform:uppercase;letter-spacing:.03em;border-radius:100px;padding:6px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}' +
      '.nube-ex-uso-camp{background:#C9F507;color:#0F0E0C}.nube-ex-rep{position:absolute;top:10px;left:10px;background:#C9F507;color:#0F0E0C;font:700 11px Barlow,sans-serif;text-transform:uppercase;letter-spacing:.04em;border-radius:6px;padding:2px 7px}' +
      '.nube-ex-nom2{font:500 13px/1.3 Barlow,sans-serif;color:#0F0E0C;padding:0 4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}' +
      '.nube-ex-tam2{font:500 12px Barlow,sans-serif;color:#5D6055;padding:0 4px}' +
      '.nube-ex-acc{display:flex;gap:6px;padding:0 2px 2px}' +
      '.nube-ex-acc button{flex:1;min-height:38px;border-radius:999px;font:700 13.5px Barlow,sans-serif;cursor:pointer}' +
      '.nube-ex-bajar{background:#fff;border:1px solid #E4E6DB;color:#0F0E0C}' +
      '.nube-ex-bajar:hover{border-color:#0F0E0C}' +
      '.nube-ex-borrar{background:transparent;border:1px solid transparent;color:#B42318}' +
      '.nube-ex-borrar:hover{border-color:#F4C7C3;background:#FFF5F4}' +
      '.nube-dlg-fondo{position:fixed;inset:0;z-index:2147482500;background:rgba(15,14,12,.55);display:flex;align-items:center;justify-content:center;padding:20px}' +
      '.nube-dlg{background:#fff;border-radius:20px;width:min(620px,100%);max-height:88vh;overflow:auto;padding:22px 24px;font:400 15px/1.5 Barlow,sans-serif;color:#0F0E0C;box-shadow:0 24px 60px rgba(0,0,0,.35)}' +
      '.nube-dlg h3{margin:0 0 8px;font:800 21px/1.25 "Inter Tight",sans-serif}' +
      '.nube-dlg ul{margin:6px 0 14px;padding-left:20px}' +
      '.nube-dlg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin:8px 0 16px}' +
      '.nube-dlg-op{border:2px solid transparent;border-radius:14px;padding:4px;background:#F6F7F1;cursor:pointer;text-align:left;font:500 12px/1.25 Barlow,sans-serif}' +
      '.nube-dlg-op img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block;margin-bottom:4px;background:#E4E6DB}' +
      '.nube-dlg-op[aria-pressed="true"]{border-color:#0F0E0C;background:#fff}' +
      '.nube-dlg-op small{display:block;color:#5D6055}' +
      '.nube-dlg-acc{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:flex-end}' +
      '.nube-dlg-acc button{min-height:42px;border-radius:999px;padding:8px 18px;font:700 14px Barlow,sans-serif;cursor:pointer;border:1px solid #E4E6DB;background:#fff;color:#0F0E0C}' +
      '.nube-dlg-acc .si{background:#C9F507;border-color:#C9F507;box-shadow:0 3px 0 #8FAE00}' +
      '.nube-dlg-acc .si:disabled{opacity:.4;box-shadow:none;cursor:default}' +
      '.nube-dlg-acc .peligro{background:transparent;border-color:transparent;color:#B42318;text-decoration:underline}';
    document.head.appendChild(s);
  }
  // Ventanita: confirmar la eliminación y, si el archivo se usa en posts, elegir con qué imagen cambiarlo.
  function dialogoEliminar(f, hermanos, alTerminar, aviso) {
    usosDe(f.id).then(function (usos) {
      var fondo = document.createElement('div'); fondo.className = 'nube-dlg-fondo';
      var igual = function (x) { return x.md5Checksum && x.md5Checksum === f.md5Checksum; };
      var otros = hermanos.filter(function (x) { return x.id !== f.id && (!/^video\//.test(f.mimeType || '') ? /^image\//.test(x.mimeType || '') : true); })
        .sort(function (a, b) { return (igual(b) ? 1 : 0) - (igual(a) ? 1 : 0); });
      var elegido = usos.length && otros[0] && igual(otros[0]) ? otros[0].id : '';
      fondo.innerHTML = '<div class="nube-dlg" role="dialog" aria-modal="true" aria-labelledby="nube-dlg-t">' +
        (usos.length
          ? '<h3 id="nube-dlg-t">Ojo: este archivo se usa en ' + usos.length + (usos.length === 1 ? ' publicación' : ' publicaciones') + '</h3>' +
            '<ul>' + usos.map(function (u) { return '<li><b>' + esc(u.donde) + ':</b> ' + esc(u.titulo) + '</li>'; }).join('') + '</ul>' +
            (otros.length
              ? '<p>Para que no queden vacías, elige con qué archivo lo cambio' + (elegido ? ' (ya marqué uno <b>igual</b>)' : '') + ':</p>' +
                '<div class="nube-dlg-grid">' + otros.slice(0, 24).map(function (x) {
                  var src = miniGrande(x, 300);
                  return '<button type="button" class="nube-dlg-op" data-id="' + esc(x.id) + '" aria-pressed="' + (x.id === elegido) + '">' +
                    (src ? '<img src="' + esc(src) + '" alt="" referrerpolicy="no-referrer">' : '<img alt="">') +
                    (igual(x) ? '<b>Igual</b>' : '') + '<small>' + esc(x.name) + '</small></button>';
                }).join('') + '</div>'
              : '<p>No hay otro archivo en esta carpeta para cambiarlo. Si lo eliminas, esas publicaciones se quedan sin este material.</p>')
          : '<h3 id="nube-dlg-t">¿Eliminar este archivo?</h3><p><b>' + esc(f.name) + '</b> no se usa en ninguna publicación.</p>') +
        '<p style="color:#5D6055;font-size:13.5px">Se va a la papelera de tu Google Drive: ahí lo puedes recuperar unos 30 días.</p>' +
        '<div class="nube-dlg-acc"><button type="button" data-a="no">Cancelar</button>' +
        (usos.length && otros.length
          ? '<button type="button" class="peligro" data-a="solo">Eliminar sin cambiar</button><button type="button" class="si" data-a="cambiar"' + (elegido ? '' : ' disabled') + '>Cambiar y eliminar</button>'
          : '<button type="button" class="si" data-a="solo">Eliminar</button>') +
        '</div></div>';
      function cerrar() { fondo.remove(); document.removeEventListener('keydown', esc1, true); }
      function esc1(e) { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } }
      fondo.addEventListener('click', function (e) {
        if (e.target === fondo) return cerrar();
        var op = e.target.closest('.nube-dlg-op');
        if (op) {
          elegido = op.dataset.id;
          fondo.querySelectorAll('.nube-dlg-op').forEach(function (b) { b.setAttribute('aria-pressed', String(b === op)); });
          var si = fondo.querySelector('[data-a="cambiar"]'); if (si) si.disabled = false;
          return;
        }
        var a = e.target.closest('[data-a]'); if (!a) return;
        if (a.dataset.a === 'no') return cerrar();
        if (a.dataset.a === 'solo' && usos.length && !confirm('Esas publicaciones se van a quedar sin este material. ¿Eliminar de todos modos?')) return;
        cerrar();
        var paso = a.dataset.a === 'cambiar' && elegido
          ? (aviso('Cambiando el archivo en tus publicaciones…'), reemplazarEnPosts(f.id, elegido))
          : Promise.resolve(0);
        paso.then(function (n) {
          aviso('Eliminando…');
          return eliminar(f.id).then(function () {
            var listo = n ? '✅ Listo: lo cambié en ' + n + (n === 1 ? ' lugar' : ' lugares') + ' y lo mandé a la papelera.' : '✅ Listo: lo mandé a la papelera de tu Drive.';
            return Promise.resolve(alTerminar()).then(function () { aviso(listo); });
          });
        }).catch(function (e) { aviso(e && e.message === 'sesion' ? 'Conecta tu Drive primero.' : 'No se pudo eliminar. Intenta de nuevo.'); });
      });
      document.addEventListener('keydown', esc1, true);
      document.body.appendChild(fondo);
      var foco = fondo.querySelector('[data-a="no"]'); if (foco) foco.focus();
    });
  }
  function montarExplorador(host) {
    ponerCssExplorador();
    var AREAS = areasOrdenadas();
    var actual = AREAS[0], archivos = [];
    host.innerHTML = '<div class="nube-ex">' +
      '<div class="nube-ex-top"><div class="nube-ex-tabs" role="tablist">' + AREAS.map(function (a) {
        return '<button type="button" role="tab" class="pb-chip nube-ex-tab" data-k="' + a.k + '">' + esc(a.t) + '</button>';
      }).join('') + '</div>' +
      '</div>' +
      '<p class="nube-ex-ayuda">Acomoda las carpetas arrastrándolas, como te quede más a la mano.</p>' +
      '<div class="pb-card nube-ex-zona" tabindex="0">Arrastra archivos aquí o <label class="nube-ex-elegir">elige archivos<input type="file" multiple hidden></label>' +
      '<small class="nube-ex-dest"></small></div>' +
      '<p class="nube-ex-estado" aria-live="polite"></p><div class="nube-ex-grid nube-ex-lista"></div>' +
      '<div class="nube-ex-vieja" hidden></div></div>';
    var $ = function (s) { return host.querySelector(s); };
    var estado = $('.nube-ex-estado'), lista = $('.nube-ex-lista'), zona = $('.nube-ex-zona');
    function aviso(t) { estado.textContent = t || ''; }
    hacerAcomodable($('.nube-ex-tabs'), guardarOrden);
    function marcarTab() {
      host.querySelectorAll('.nube-ex-tab').forEach(function (b) { b.classList.toggle('activo', b.dataset.k === actual.k); b.setAttribute('aria-selected', String(b.dataset.k === actual.k)); });
      $('.nube-ex-dest').textContent = 'Se guardan en: ' + nombreRaiz() + ' / ' + actual.ruta.join(' / ');
    }
    // Las imágenes usan la miniatura de Google; si no carga, se baja el archivo. Los videos se cargan al tocar ▶.
    var vistas = {};
    function bajarVista(th, f, comoVideo) {
      if (vistas[f.id]) return pintarArchivo(th, f, vistas[f.id], comoVideo);
      th.dataset.cargando = '1';
      bajarBlob(f.id).then(function (b) { var u = URL.createObjectURL(b); vistas[f.id] = u; pintarArchivo(th, f, u, comoVideo); })
        .catch(function () { th.innerHTML = '<span class="nube-ex-doc">🖼️</span>'; });
    }
    function pintarArchivo(th, f, u, comoVideo) {
      var rep = ''; th.querySelectorAll('.nube-ex-rep,.nube-ex-uso').forEach(function (x) { rep += x.outerHTML; });
      th.innerHTML = (comoVideo ? '<video src="' + u + '" controls autoplay playsinline></video>' : '<img src="' + u + '" alt="">') + rep;
    }
    function tarjetaHTML(f, repetido) {
      var esImg = /^image\//.test(f.mimeType || ''), esVid = /^video\//.test(f.mimeType || '');
      var src = miniGrande(f, 600);
      var th = (src && (esImg || esVid)) ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer" data-falla="' + (esImg ? 'bajar' : 'quitar') + '">' : (esImg ? '<img alt="" data-falla="bajar">' : (esVid ? '' : '<span class="nube-ex-doc">📄</span>'));
      return '<div class="nube-ex-card" data-id="' + esc(f.id) + '">' +
        '<div class="nube-ex-th">' + th + (esVid ? '<button type="button" class="nube-ex-play" aria-label="Ver video"></button>' : '') + (repetido ? '<span class="nube-ex-rep">Repetido</span>' : '') + '</div>' +
        '<div class="nube-ex-nom2" title="' + esc(f.name) + '">' + esc(f.name) + '</div>' +
        '<div class="nube-ex-tam2">' + tamano(f.size) + '</div>' +
        '<div class="nube-ex-acc"><button type="button" class="nube-ex-bajar">Descargar</button><button type="button" class="nube-ex-borrar">Eliminar</button></div></div>';
    }
    function porId(id) { return archivos.filter(function (x) { return x.id === id; })[0]; }
    function refrescar() {
      aviso('Cargando…'); lista.innerHTML = ''; estado.classList.remove('nube-ex-falta');
      cargarVieja();
      return listar(actual.ruta).then(function (fs) {
        archivos = fs;
        var cuenta = {}; fs.forEach(function (f) { if (f.md5Checksum) cuenta[f.md5Checksum] = (cuenta[f.md5Checksum] || 0) + 1; });
        var reps = fs.filter(function (f) { return f.md5Checksum && cuenta[f.md5Checksum] > 1; }).length;
        aviso(fs.length ? (reps ? 'Tienes ' + reps + ' archivos repetidos: los marqué para que puedas limpiar.' : '') : 'Esta carpeta está vacía.');
        lista.innerHTML = fs.map(function (f) { return tarjetaHTML(f, f.md5Checksum && cuenta[f.md5Checksum] > 1); }).join('');
        ponerUsos(fs, lista, 'data-id');
        lista.querySelectorAll('img[data-falla]').forEach(function (im) {
          var card = im.closest('.nube-ex-card'), f = porId(card.dataset.id);
          var falla = function () { if (im.dataset.falla === 'bajar') bajarVista(im.parentNode, f, false); else im.remove(); };
          if (!im.getAttribute('src')) falla(); else im.addEventListener('error', falla, { once: true });
        });
      }).catch(function (e) {
        var sesion = e.message === 'sesion';
        estado.classList.toggle('nube-ex-falta', sesion);
        aviso(sesion ? 'Conecta tu Drive para ver tus archivos.' : 'No pude cargar la carpeta. Intenta de nuevo.');
      });
    }
    // Archivos que siguen en la carpeta anterior «Hub de Jefes»: se elige cuáles son de esta marca.
    var vieja = { id: null, archivos: [], todos: [] };
    // Archivos que esta marca marcó como «de otra marca» (se guardan por hub; el archivo no se toca, solo se oculta de esta lista).
    var ocultos = {}, verOcultos = false, ocultosLeidos = false;
    function llaveOcultos() { return hubActual() + ':archivos-ocultos'; }
    function leerOcultos() {
      if (ocultosLeidos || !window.storage) return Promise.resolve();
      return leerJSON(llaveOcultos()).then(function (a) { ocultos = {}; (Array.isArray(a) ? a : []).forEach(function (id) { ocultos[id] = true; }); ocultosLeidos = true; });
    }
    function guardarOcultos() { if (window.storage) window.storage.set(llaveOcultos(), JSON.stringify(Object.keys(ocultos))).catch(function () {}); }
    // Código propio del hub (3 primeras letras: visionaria → VIS). Un archivo con OTRO código es de otra marca y se oculta solo.
    function codigoPropio() { return String(hubActual() || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase(); }
    function esAjeno(f) { var c = codigoDe(f.name); return !!ocultos[f.id] || (!!c && c !== codigoPropio()); }
    function filtrarVieja() { vieja.archivos = (vieja.todos || []).filter(function (f) { return verOcultos || !esAjeno(f); }); }
    // Código de 3 letras del nombre del archivo (Cc_VIS_p_27…, VIS3_003_…): dice de qué marca o producto es.
    function codigoDe(n) { var m = /^[A-Za-z]{2}_([A-Z0-9]{3})_/.exec(n || '') || /^([A-Z0-9]{3})[T3]?_\d{3}_/.exec(n || ''); return m ? m[1] : ''; }
    function pintarVieja() {
      var cont = $('.nube-ex-vieja'), hub = hubActual();
      var nOcultos = (vieja.todos || []).filter(esAjeno).length;
      // Si no queda nada de esta marca, no se muestra nada (ni título, ni botones, ni aviso).
      if (!vieja.archivos.length) { cont.hidden = true; cont.innerHTML = ''; return; }
      cont.hidden = false;
      cont.innerHTML = '<h3 class="nube-ex-vt">📦 En tu carpeta anterior «' + esc(CARPETA) + '» (' + vieja.archivos.length + ')</h3>' +
        '<p class="nube-ex-ayuda">Antes todas las marcas guardaban aquí y se mezclaban. Pasa a «' + esc(nombreRaiz()) + '» solo los que son de <b>' + esc(hub) + '</b>; los demás se quedan donde están (son de otra marca).</p>' +
        '<div class="nube-ex-vtodos">' + botonesCodigo(hub) + '<button type="button" class="nube-ex-bajar nube-ex-vmover-todos">Pasar todos a ' + esc(hub) + '</button></div>' +
        '<div class="nube-ex-grid">' + vieja.archivos.map(function (f) {
          var esVid = /^video\//.test(f.mimeType || ''), src = miniGrande(f, 400);
          var th = src ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="nube-ex-doc">' + (esVid ? '🎬' : '🖼️') + '</span>';
          return '<div class="nube-ex-card" data-vid="' + esc(f.id) + '"><div class="nube-ex-th">' + th + '</div>' +
            '<div class="nube-ex-nom2" title="' + esc(f.name) + '">' + esc(f.name) + '</div><div class="nube-ex-tam2">' + tamano(f.size) + '</div>' +
            '<div class="nube-ex-acc"><button type="button" class="nube-ex-bajar nube-ex-vmover">Es de ' + esc(hub) + '</button></div></div>';
        }).join('') + '</div>' +
        (nOcultos ? '<p class="nube-ex-ayuda" style="margin-top:14px">Los archivos con el código de otra marca (por ejemplo JMP) son del Hub de Jefes: ya están en su carpeta y aquí se ocultan solos. <button type="button" class="nube-ex-bajar nube-ex-vver-ocultos">' + (verOcultos ? 'Volver a ocultar' : 'Mostrar') + ' los ' + nOcultos + ' de otra marca</button></p>' : '');
      ponerUsos(vieja.archivos, cont, 'data-vid');
    }
    // Un botón por cada código que aparece en los nombres: el que coincide con el hub va primero y resaltado.
    function botonesCodigo(hub) {
      var cuenta = {}; vieja.archivos.forEach(function (f) { var c = codigoDe(f.name); if (c) cuenta[c] = (cuenta[c] || 0) + 1; });
      var propio = String(hub || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase();
      return Object.keys(cuenta).sort(function (a, b) { return (b === propio) - (a === propio) || cuenta[b] - cuenta[a]; }).map(function (c) {
        return '<button type="button" class="nube-ex-bajar nube-ex-vcodigo' + (c === propio ? ' nube-ex-vpropio' : '') + '" data-cod="' + esc(c) + '">Pasar los «' + esc(c) + '» (' + cuenta[c] + ')</button>';
      }).join('');
    }
    function cargarVieja() {
      vieja = { id: null, archivos: [], todos: [] }; pintarVieja();
      return listarViejos(actual.ruta).then(function (r) { return leerOcultos().then(function () { vieja = { id: r.id, todos: r.archivos, archivos: [] }; filtrarVieja(); pintarVieja(); }); }).catch(function () { /* sin Drive o sin carpeta anterior: no se muestra */ });
    }
    function pasarArchivos(ids) {
      if (!ids.length || !vieja.id) return Promise.resolve();
      var hechos = 0;
      return ids.reduce(function (p, id) {
        return p.then(function () { aviso('Pasando ' + (hechos + 1) + ' de ' + ids.length + '…'); return moverA(id, vieja.id, actual.ruta).then(function () { hechos++; vieja.todos = vieja.todos.filter(function (x) { return x.id !== id; }); filtrarVieja(); }); });
      }, Promise.resolve()).then(function () { aviso('Listo: ' + hechos + ' archivo(s) pasaron a ' + nombreRaiz() + '.'); })
        .catch(function () { aviso('No se pudieron pasar todos (' + hechos + ' sí). Intenta de nuevo.'); })
        .then(function () { pintarVieja(); return refrescar(); });
    }
    function subirVarios(files) {
      var lis = Array.prototype.slice.call(files || []);
      if (!lis.length) return;
      aviso('Subiendo ' + lis.length + ' archivo(s)…');
      lis.reduce(function (p, f) {
        return p.then(function () { return subir(f, f.name, actual.ruta); });
      }, Promise.resolve()).then(function () { aviso('Listo.'); refrescar(); })
        .catch(function (e) { aviso(e.message === 'sesion' ? 'Conecta tu Drive primero.' : 'No se pudo subir todo. Revisa e intenta de nuevo.'); });
    }
    host.addEventListener('click', function (e) {
      var vm = e.target.closest('.nube-ex-vmover');
      if (vm) { pasarArchivos([vm.closest('.nube-ex-card').dataset.vid]); return; }
      var vo = e.target.closest('.nube-ex-vocultar');
      if (vo) { vieja.archivos.forEach(function (x) { if (codigoDe(x.name) === vo.dataset.cod) ocultos[x.id] = true; }); guardarOcultos(); filtrarVieja(); pintarVieja(); return; }
      if (e.target.closest('.nube-ex-vver-ocultos')) { verOcultos = !verOcultos; filtrarVieja(); pintarVieja(); return; }
      var vc = e.target.closest('.nube-ex-vcodigo');
      if (vc) { pasarArchivos(vieja.archivos.filter(function (x) { return codigoDe(x.name) === vc.dataset.cod; }).map(function (x) { return x.id; })); return; }
      if (e.target.closest('.nube-ex-vmover-todos')) { pasarArchivos(vieja.archivos.map(function (x) { return x.id; })); return; }
      var card = e.target.closest('.nube-ex-card'), f = card && porId(card.dataset.id);
      if (f && e.target.closest('.nube-ex-play')) { bajarVista(card.querySelector('.nube-ex-th'), f, true); return; }
      var t = e.target.closest('[data-k]');
      if (t && t.classList.contains('nube-ex-tab')) {
        actual = AREAS.filter(function (a) { return a.k === t.dataset.k; })[0];
        marcarTab(); refrescar(); return;
      }
      if (e.target.closest('.nube-ex-falta')) {
        conectar().then(function () { refrescar(); }).catch(function (e) { aviso(motivo(e)); });
        return;
      }
      if (f && e.target.closest('.nube-ex-bajar')) { aviso('Descargando…'); descargar(f).then(function () { aviso(''); }).catch(function () { aviso('No se pudo descargar.'); }); return; }
      if (f && e.target.closest('.nube-ex-borrar')) dialogoEliminar(f, archivos, refrescar, aviso);
    });
    $('.nube-ex-elegir input').addEventListener('change', function (e) { var f = e.target.files; e.target.value = ''; subirVarios(f); });
    zona.addEventListener('dragover', function (e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') < 0) return; e.preventDefault(); zona.classList.add('arrastrando'); });
    zona.addEventListener('dragleave', function () { zona.classList.remove('arrastrando'); });
    zona.addEventListener('drop', function (e) { e.preventDefault(); zona.classList.remove('arrastrando'); subirVarios(e.dataTransfer.files); });
    document.addEventListener('jh-drive-conectado', function () { refrescar(); });
    marcarTab();
    refrescar();
  }

  if (config()) { try { cargarGis().catch(function () {}); } catch (e) {} }
  window.JHNube = { esVideoDe: esVideoDe, nombreRaiz: nombreRaiz, eliminar: eliminar, linkDe: linkDe, usosDe: usosDe, areasOrdenadas: areasOrdenadas, guardarOrden: guardarOrden, hacerAcomodable: hacerAcomodable, miniGrande: miniGrande, montar: montar, migrar: migrar, conectadoAhora: conectadoAhora, yaConecto: yaConecto, renovarSiHaceFalta: renovarSiHaceFalta, listar: listar, bajarBlob: bajarBlob, miniaturaDe: miniaturaDe, subir: subir, descargar: descargar, conectar: conectar, montarExplorador: montarExplorador, CARPETAS: CARPETAS, imagenesDe: imagenesDe, referenciasParaImagen: referenciasParaImagen };
})();
