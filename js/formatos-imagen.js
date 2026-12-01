/* Formatos de imagen para redes (los usan el Jefe de Contenido —botón Producir— y el Jefe Productor IA).
   El generador de OpenAI entrega 1024×1024 o 1024×1536; aquí se recorta al tamaño exacto de cada red
   (recorte centrado, sin deformar). Nada de marca va escrito aquí. */
(function (g) {
  const FORMATOS = {
    cuadrada: { id: 'cuadrada', tamano: 'cuadrado', nombre: 'Cuadrada', w: 1080, h: 1080, ratio: '1:1', uso: 'Post del feed' },
    portada:  { id: 'portada',  tamano: 'portada',  nombre: 'Portada reel', w: 1080, h: 1920, ratio: '9:16', uso: 'Lo importante al centro (el perfil la recorta)' },
    historia: { id: 'historia', tamano: 'historia', nombre: 'Historia', w: 1080, h: 1920, ratio: '9:16', uso: 'Arriba y abajo libres' },
    carrusel: { id: 'carrusel', tamano: 'carrusel', nombre: 'Carrusel', w: 1080, h: 1350, ratio: '4:5', uso: 'Varias láminas con el mismo estilo', multiple: true },
  };
  const ORDEN = ['cuadrada', 'portada', 'historia', 'carrusel'];
  const LAMINAS = { min: 2, max: 6, inicial: 3 };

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

  // Deja la imagen creada en el tamaño exacto del formato (PNG para descargar sin pérdida).
  function ajustar(dataUrl, id) {
    const f = FORMATOS[id];
    return new Promise((resolve) => {
      if (!f || typeof Image === 'undefined') { resolve(dataUrl); return; }
      const img = new Image();
      img.onload = () => {
        const r = recorte(img.naturalWidth, img.naturalHeight, f.w, f.h);
        const c = document.createElement('canvas'); c.width = f.w; c.height = f.h;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, f.w, f.h);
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

  // Estilos de las figuritas (una sola vez por página).
  function estilos() {
    if (typeof document === 'undefined' || document.getElementById('fi-css')) return;
    const s = document.createElement('style'); s.id = 'fi-css';
    s.textContent = '.fi-fig{position:relative;display:inline-block;border:2px solid currentColor;border-radius:4px;flex:none;}'
      + '.fi-portada::after{content:"";position:absolute;left:2px;right:2px;top:28%;bottom:28%;border:1.5px dashed currentColor;border-radius:2px;opacity:.6;}'
      + '.fi-historia::before,.fi-historia::after{content:"";position:absolute;left:0;right:0;height:16%;background:currentColor;opacity:.25;}'
      + '.fi-historia::before{top:0}.fi-historia::after{bottom:0}'
      + '.fi-capa{position:absolute;inset:-2px;border:2px solid currentColor;border-radius:4px;opacity:.35;transform:translate(5px,-4px);}'
      + '.fi-capa2{opacity:.18;transform:translate(10px,-8px);}';
    document.head.appendChild(s);
  }

  const api = { FORMATOS, ORDEN, LAMINAS, formatoDePost, recorte, figura, ajustar, chica, estilos };
  g.FormatosImagen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
