/* Formatos de imagen para redes (los usan el Jefe de Contenido —botón Producir— y el Jefe de Diseño con IA).
   El generador de OpenAI entrega 1024×1024 o 1024×1536; aquí se recorta al tamaño exacto de cada red
   (recorte centrado, sin deformar). Nada de marca va escrito aquí. */
(function (g) {
  const FORMATOS = {
    cuadrada: { id: 'cuadrada', tamano: 'cuadrado', nombre: 'Cuadrada', w: 1080, h: 1080, ratio: '1:1', uso: 'Post del feed' },
    portada:  { id: 'portada',  tamano: 'portada',  nombre: 'Portada reel', w: 1080, h: 1920, ratio: '9:16', uso: 'Lo importante dentro de la zona segura del Reel' },
    historia: { id: 'historia', tamano: 'historia', nombre: 'Historia', w: 1080, h: 1920, ratio: '9:16', uso: 'Tamaño Reel: lo importante en la zona segura' },
    carrusel: { id: 'carrusel', tamano: 'carrusel', nombre: 'Carrusel', w: 1080, h: 1350, ratio: '4:5', uso: 'Varias láminas con el mismo estilo', multiple: true },
  };
  const ORDEN = ['cuadrada', 'portada', 'historia', 'carrusel'];
  const LAMINAS = { min: 2, max: 10, inicial: 3, tope: 20 }; // max = deslizador; tope = hasta donde llega el botón «+»

  // Formato del post (en Contenido/Productor) → formato de imagen que se propone de entrada.
  function formatoDePost(formato) {
    const f = (formato || '').toString().toLowerCase();
    if (f === 'carrusel') return 'carrusel';
    if (f === 'historia') return 'historia';
    if (f === 'reel' || f === 'video') return 'portada';
    return 'cuadrada';
  }

  // Recorte centrado tipo "cover": qué parte de la imagen original llena el tamaño final.
  function recorte(srcW, srcH, w, h) {
    const k = Math.max(w / srcW, h / srcH);
    const sw = w / k, sh = h / k;
    return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
  }

  // Figurita del tamaño (rectángulo con la proporción real) para los botones.
  function figura(id) {
    const f = FORMATOS[id]; if (!f) return '';
    const alto = 34, ancho = Math.round(alto * f.w / f.h);
    const extra = id === 'carrusel' ? '<i class="fi-capa"></i><i class="fi-capa fi-capa2"></i>' : '';
    return `<span class="fi-fig fi-${id}" style="width:${ancho}px;height:${alto}px" aria-hidden="true">${extra}</span>`;
  }

  // Cómo encaja la imagen en el tamaño final. Si la proporción casi coincide (±2%), se recorta centrado (se pierden
  // unos pocos pixeles). Si no (el generador dio una medida fija), la imagen entra COMPLETA y la orilla que falta se
  // completa con el mismo fondo difuminado: nunca se corta un texto.
  function encaje(srcW, srcH, w, h) {
    const diferencia = Math.abs((srcW / srcH) / (w / h) - 1);
    if (diferencia <= 0.02) return { modo: 'recorte', ...recorte(srcW, srcH, w, h) };
    const k = Math.min(w / srcW, h / srcH);
    const dw = srcW * k, dh = srcH * k;
    return { modo: 'completa', dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh };
  }

  // Deja la imagen creada en el tamaño exacto del formato (PNG para descargar sin pérdida).
  function ajustar(dataUrl, id) {
    const f = FORMATOS[id];
    return new Promise((resolve) => {
      if (!f || typeof Image === 'undefined') { resolve(dataUrl); return; }
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = f.w; c.height = f.h;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        const e = encaje(img.naturalWidth, img.naturalHeight, f.w, f.h);
        if (e.modo === 'recorte') ctx.drawImage(img, e.sx, e.sy, e.sw, e.sh, 0, 0, f.w, f.h);
        else {
          // Fondo: la misma imagen llenando todo, difuminada y un poco más oscura; encima, la imagen completa.
          const r = recorte(img.naturalWidth, img.naturalHeight, f.w, f.h);
          ctx.filter = 'blur(40px) brightness(0.85)';
          ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, -60, -60, f.w + 120, f.h + 120);
          ctx.filter = 'none';
          ctx.drawImage(img, e.dx, e.dy, e.dw, e.dh);
        }
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  // Versión chica en JPG (para mandarla como guía de estilo a las siguientes láminas del carrusel).
  function chica(dataUrl, lado) {
    return new Promise((resolve) => {
      if (typeof Image === 'undefined') { resolve(null); return; }
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, (lado || 768) / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', 0.82);
        resolve({ mediaType: 'image/jpeg', data: url.split(',')[1], dataUrl: url });
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  // Letras del ADN (mismos ids que FONT_COMBOS en ADN.html): [familia, peso, consulta de Google Fonts].
  const LETRAS = {
    'bold-impact': [['Bebas Neue', 400, 'Bebas+Neue'], ['Barlow', 400, 'Barlow:wght@400']],
    'modern-clean': [['Montserrat', 800, 'Montserrat:wght@800'], ['Lato', 400, 'Lato:wght@400']],
    'elegant-luxury': [['Playfair Display', 700, 'Playfair+Display:wght@700'], ['Raleway', 400, 'Raleway:wght@400']],
    'sporty-dynamic': [['Oswald', 700, 'Oswald:wght@700'], ['Roboto', 400, 'Roboto:wght@400']],
    'varsity-sport': [['Anton', 400, 'Anton'], ['Barlow', 400, 'Barlow:wght@400']],
    'western-rustic': [['Rye', 400, 'Rye'], ['Roboto Slab', 400, 'Roboto+Slab:wght@400']],
    'friendly-rounded': [['Quicksand', 700, 'Quicksand:wght@700'], ['Nunito', 400, 'Nunito:wght@400']],
    'tech-digital': [['Space Grotesk', 700, 'Space+Grotesk:wght@700'], ['Barlow', 400, 'Barlow:wght@400']],
    'warm-editorial': [['DM Serif Display', 400, 'DM+Serif+Display'], ['DM Sans', 400, 'DM+Sans:wght@400']],
    'retro-script': [['Pacifico', 400, 'Pacifico'], ['Nunito', 400, 'Nunito:wght@400']],
    'bold-serif': [['Abril Fatface', 400, 'Abril+Fatface'], ['Lato', 400, 'Lato:wght@400']],
    'clean-geometric': [['Poppins', 700, 'Poppins:wght@700'], ['Inter', 400, 'Inter:wght@400']],
  };
  // Muestra de las letras reales de la marca (se dibuja aquí con la fuente cargada y se manda como imagen al generador,
  // que no puede instalar fuentes pero así las imita mucho mejor). Una vez por página.
  const muestras = {};
  function muestraLetras(hub) {
    if (muestras[hub]) return muestras[hub];
    muestras[hub] = (async () => {
      if (typeof document === 'undefined' || !g.storage) return null;
      const r = await g.storage.get(hub + ':brand-book.visual');
      const v = r && r.value ? JSON.parse(r.value) : null;
      const par = v && LETRAS[v.tipografia_combo]; if (!par) return null;
      const id = 'fi-letras-' + v.tipografia_combo;
      if (!document.getElementById(id)) {
        const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet';
        l.href = 'https://fonts.googleapis.com/css2?' + par.map((f) => 'family=' + f[2]).join('&') + '&display=swap';
        document.head.appendChild(l);
        await new Promise((ok) => { l.onload = ok; l.onerror = ok; setTimeout(ok, 4000); });
      }
      const [t, x] = par;
      await Promise.all([document.fonts.load(`${t[1]} 120px "${t[0]}"`), document.fonts.load(`${x[1]} 40px "${x[0]}"`)]);
      if (!document.fonts.check(`${t[1]} 120px "${t[0]}"`)) return null;
      const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#111111'; ctx.textBaseline = 'top';
      ctx.font = `${t[1]} 120px "${t[0]}"`; ctx.fillText('Titular Ñ 2026', 56, 50);
      ctx.font = `${t[1]} 76px "${t[0]}"`; ctx.fillText('ABCDEFG abcdefg ¿!', 56, 200);
      ctx.font = `${x[1]} 40px "${x[0]}"`;
      ['Texto chico de la marca: así se escriben', 'los párrafos, las listas y los datos.', 'áéíóú ñ 0123456789 · %$@'].forEach((s, i) => ctx.fillText(s, 56, 340 + i * 58));
      ctx.font = '600 24px sans-serif'; ctx.fillStyle = '#888888';
      ctx.fillText(`Títulos: ${t[0]} · Texto: ${x[0]}`, 56, 580);
      const url = c.toDataURL('image/jpeg', 0.85);
      return { mediaType: 'image/jpeg', data: url.split(',')[1], familias: [t[0], x[0]] };
    })().catch(() => null);
    return muestras[hub];
  }

  // Estilos de las figuritas (una sola vez por página).
  function estilos() {
    if (typeof document === 'undefined' || document.getElementById('fi-css')) return;
    const s = document.createElement('style'); s.id = 'fi-css';
    s.textContent = '.fi-fig{position:relative;display:inline-block;border:2px solid currentColor;border-radius:4px;flex:none;}'
      + '.fi-portada::after{content:"";position:absolute;left:2px;right:2px;top:28%;bottom:28%;border:1.5px dashed currentColor;border-radius:2px;opacity:.6;}'
      + '.fi-historia::before,.fi-historia::after{content:"";position:absolute;left:0;right:0;background:currentColor;opacity:.25;}'
      + '.fi-historia::before{top:0;height:14%}.fi-historia::after{bottom:0;height:35%}'
      + '.fi-capa{position:absolute;inset:-2px;border:2px solid currentColor;border-radius:4px;opacity:.35;transform:translate(5px,-4px);}'
      + '.fi-capa2{opacity:.18;transform:translate(10px,-8px);}';
    document.head.appendChild(s);
  }

  const api = { FORMATOS, ORDEN, LAMINAS, LETRAS, formatoDePost, recorte, encaje, figura, ajustar, chica, estilos, muestraLetras };
  g.FormatosImagen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
