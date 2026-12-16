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
  function carpeta(ruta) {
    return buscarOCrear(CARPETA, null).then(function (raiz) {
      // Se recuerda el id de «Hub de Jefes» para que el link fijo de la barra abra esa carpeta.
      try { localStorage.setItem('jh-nube-raiz', raiz); } catch (e) {}
      return (ruta || []).reduce(function (p, nombre) {
        return p.then(function (id) { return buscarOCrear(nombre, id); });
      }, Promise.resolve(raiz));
    });
  }

  function listar(ruta) {
    return carpeta(ruta || CARPETAS.campana).then(function (id) {
      var q = "'" + id + "' in parents and trashed=false";
      return api('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&orderBy=modifiedTime desc&pageSize=200&fields=files(id,name,mimeType,size,modifiedTime)').then(function (r) { return r.json(); });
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
          '<small>Tus archivos se guardan en tu propio Drive, en la carpeta «' + CARPETA + '».</small></div>' +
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

  // Explorador «Mis archivos»: las 3 áreas de «Hub de Jefes», con su lista, subida y descarga.
  function montarExplorador(host) {
    var AREAS = [
      { k: 'material', t: 'Material crudo', ruta: CARPETAS.material },
      { k: 'campana', t: 'Anuncios (Campañas)', ruta: CARPETAS.campana },
      { k: 'contenido', t: 'Contenido', ruta: CARPETAS.contenido },
      { k: 'ia', t: 'Creaciones IA sin usar', ruta: CARPETAS.ia },
      { k: 'misref', t: 'Mis referencias', ruta: CARPETAS.misref },
      { k: 'estilo', t: 'Referencias de estilo', ruta: CARPETAS.estilo }
    ];
    var actual = AREAS[0];
    host.innerHTML = '<div class="nube-ex">' +
      '<div class="nube-ex-top"><div class="nube-ex-tabs" role="tablist">' + AREAS.map(function (a) {
        return '<button type="button" role="tab" class="pb-chip nube-ex-tab" data-k="' + a.k + '">' + esc(a.t) + '</button>';
      }).join('') + '</div>' +
      '</div>' +
      '<div class="pb-card nube-ex-zona" tabindex="0">Arrastra archivos aquí o <label class="nube-ex-elegir">elige archivos<input type="file" multiple hidden></label>' +
      '<small class="nube-ex-dest"></small></div>' +
      '<p class="nube-ex-estado" aria-live="polite"></p><div class="nube-ex-lista"></div></div>';
    var $ = function (s) { return host.querySelector(s); };
    var estado = $('.nube-ex-estado'), lista = $('.nube-ex-lista'), zona = $('.nube-ex-zona');
    function aviso(t) { estado.textContent = t || ''; }
    function marcarTab() {
      host.querySelectorAll('.nube-ex-tab').forEach(function (b) { b.classList.toggle('activo', b.dataset.k === actual.k); b.setAttribute('aria-selected', String(b.dataset.k === actual.k)); });
      $('.nube-ex-dest').textContent = 'Se guardan en: Hub de Jefes / ' + actual.ruta.join(' / ');
    }
    // Vista previa: las imágenes se cargan al verse en pantalla; los videos, al tocar «Ver».
    // Los archivos se guardan en memoria por id para no volver a bajarlos al cambiar de carpeta.
    var vistas = {};
    var observador = null;
    function cargarVista(slot) {
      var id = slot.dataset.id, tipo = slot.dataset.tipo;
      function pintar(u) {
        slot.classList.toggle('nube-ex-vista-video', tipo === 'video');
        slot.innerHTML = tipo === 'video' ? '<video src="' + u + '" controls playsinline preload="metadata"></video>' : '<img src="' + u + '" alt="">';
      }
      if (vistas[id]) return pintar(vistas[id]);
      if (slot.dataset.cargando) return;
      slot.dataset.cargando = '1';
      slot.innerHTML = '<span class="nube-ex-cargando">Cargando…</span>';
      bajarBlob(id).then(function (b) {
        var u = URL.createObjectURL(b); vistas[id] = u; delete slot.dataset.cargando; pintar(u);
      }).catch(function () {
        delete slot.dataset.cargando;
        slot.innerHTML = tipo === 'video' ? '<button type="button" class="nube-ex-ver">▶ Ver</button>' : '<span class="nube-ex-cargando">Sin vista</span>';
      });
    }
    function pintarVistas() {
      if (observador) observador.disconnect();
      observador = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entradas) {
        entradas.forEach(function (en) { if (en.isIntersecting) { observador.unobserve(en.target); cargarVista(en.target); } });
      }, { rootMargin: '150px' }) : null;
      lista.querySelectorAll('.nube-ex-vista[data-tipo="imagen"]').forEach(function (s) {
        if (vistas[s.dataset.id]) return; // ya pintada arriba
        if (observador) observador.observe(s); else cargarVista(s);
      });
    }
    function filaHTML(f) {
      var tipo = /^image\//.test(f.mimeType || '') ? 'imagen' : (/^video\//.test(f.mimeType || '') ? 'video' : '');
      var vista = tipo === 'video' ? '<span class="nube-ex-vista" data-id="' + esc(f.id) + '" data-tipo="video"><button type="button" class="nube-ex-ver">▶ Ver</button></span>'
        : tipo === 'imagen' ? '<span class="nube-ex-vista" data-id="' + esc(f.id) + '" data-tipo="imagen"></span>'
        : '<span class="nube-ex-vista nube-ex-vista-no"></span>';
      return '<div class="nube-ex-fila">' + vista + '<span class="nube-ex-nom">' + esc(f.name) + '</span><span class="nube-ex-tam">' + tamano(f.size) + '</span>' +
        '<button type="button" class="pb-btn-borde nube-ex-bajar" data-id="' + esc(f.id) + '" data-nom="' + esc(f.name) + '">Descargar</button></div>';
    }
    function refrescar() {
      aviso('Cargando…'); lista.innerHTML = ''; estado.classList.remove('nube-ex-falta');
      return listar(actual.ruta).then(function (fs) {
        aviso(fs.length ? '' : 'Esta carpeta está vacía.');
        lista.innerHTML = fs.map(filaHTML).join('');
        // Las vistas ya bajadas se pintan de una vez; el resto espera a verse.
        lista.querySelectorAll('.nube-ex-vista[data-tipo]').forEach(function (s) { if (vistas[s.dataset.id]) cargarVista(s); });
        pintarVistas();
      }).catch(function (e) {
        // Sin permiso: el aviso se resalta y, si se toca, abre el permiso de Google.
        var sesion = e.message === 'sesion';
        estado.classList.toggle('nube-ex-falta', sesion);
        aviso(sesion ? 'Conecta tu Drive para ver tus archivos.' : 'No pude cargar la carpeta. Intenta de nuevo.');
      });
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
      var ver = e.target.closest('.nube-ex-ver');
      if (ver) { cargarVista(ver.parentNode); return; }
      var t = e.target.closest('[data-k]');
      if (t && t.classList.contains('nube-ex-tab')) {
        actual = AREAS.filter(function (a) { return a.k === t.dataset.k; })[0];
        marcarTab(); refrescar(); return;
      }
      if (e.target.closest('.nube-ex-falta')) {
        conectar().then(function () { refrescar(); }).catch(function (e) { aviso(motivo(e)); });
        return;
      }
      var b = e.target.closest('.nube-ex-bajar');
      if (b) { aviso('Descargando…'); descargar({ id: b.dataset.id, name: b.dataset.nom }).then(function () { aviso(''); }).catch(function () { aviso('No se pudo descargar.'); }); }
    });
    $('.nube-ex-elegir input').addEventListener('change', function (e) { var f = e.target.files; e.target.value = ''; subirVarios(f); });
    zona.addEventListener('dragover', function (e) { e.preventDefault(); zona.classList.add('arrastrando'); });
    zona.addEventListener('dragleave', function () { zona.classList.remove('arrastrando'); });
    zona.addEventListener('drop', function (e) { e.preventDefault(); zona.classList.remove('arrastrando'); subirVarios(e.dataTransfer.files); });
    // Si se conecta el Drive desde el botón de la barra lateral, la lista se actualiza sola.
    document.addEventListener('jh-drive-conectado', function () { refrescar(); });
    marcarTab();
    refrescar();
  }

  if (config()) { try { cargarGis().catch(function () {}); } catch (e) {} }
  window.JHNube = { montar: montar, migrar: migrar, conectadoAhora: conectadoAhora, yaConecto: yaConecto, renovarSiHaceFalta: renovarSiHaceFalta, listar: listar, bajarBlob: bajarBlob, subir: subir, descargar: descargar, conectar: conectar, montarExplorador: montarExplorador, CARPETAS: CARPETAS, imagenesDe: imagenesDe, referenciasParaImagen: referenciasParaImagen };
})();
