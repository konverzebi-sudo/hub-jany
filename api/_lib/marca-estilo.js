// Estilo de marca (ADN > «Estilo de marca», guardado dentro de <hub>:brand-book.visual).
// Los generadores de imagen y video (ChatGPT, Gemini, Higgsfield) NO cargan fuentes: solo reaccionan a lo que se les
// DESCRIBE. Por eso cada combinación de tipografía trae, además del nombre de la fuente, cómo son sus letras.
// Mismos ids que FONT_COMBOS en ADN.html. Si se agrega uno ahí, agregarlo aquí y en js/anuncio-medios-ia.js y js/formatos-imagen.js.
const COMBOS = {
  'bold-impact': { fuente: 'Bebas Neue', texto: 'Barlow', mayus: true, letras: 'letras de molde condensadas y ultra gruesas, sin remates, estilo cartel deportivo', cuerpo: 'sans-serif limpia y legible' },
  'modern-clean': { fuente: 'Montserrat', texto: 'Lato', mayus: false, letras: 'sans-serif geométrica moderna, peso semibold, limpia y con buen espacio entre letras', cuerpo: 'sans-serif humanista, clara' },
  'elegant-luxury': { fuente: 'Playfair Display', texto: 'Raleway', mayus: false, letras: 'serif de alto contraste con remates finos, elegante, como de revista de moda', cuerpo: 'sans-serif fina y espaciada' },
  'sporty-dynamic': { fuente: 'Oswald', texto: 'Roboto', mayus: true, letras: 'sans-serif condensada y fuerte, con mucha energía', cuerpo: 'sans-serif neutra' },
  'varsity-sport': { fuente: 'Anton', texto: 'Barlow', mayus: true, letras: 'ultra condensada y pesadísima, estilo jersey de cancha', cuerpo: 'sans-serif limpia' },
  'western-rustic': { fuente: 'Rye', texto: 'Roboto Slab', mayus: false, letras: 'slab serif tipo cartel del viejo oeste, con remates gruesos y aire artesanal', cuerpo: 'slab serif legible' },
  'friendly-rounded': { fuente: 'Quicksand', texto: 'Nunito', mayus: false, letras: 'sans-serif redondeada, de esquinas suaves, amigable y cercana', cuerpo: 'sans-serif redondeada' },
  'tech-digital': { fuente: 'Space Grotesk', texto: 'Barlow', mayus: false, letras: 'grotesca tecnológica, geométrica y futurista pero limpia', cuerpo: 'sans-serif neutra' },
  'warm-editorial': { fuente: 'DM Serif Display', texto: 'DM Sans', mayus: false, letras: 'serif de display cálida, de editorial, con curvas suaves', cuerpo: 'sans-serif geométrica suave' },
  'retro-script': { fuente: 'Pacifico', texto: 'Nunito', mayus: false, letras: 'script de pincel redondeado y grueso, retro y casual, con letras unidas', cuerpo: 'sans-serif redondeada' },
  'bold-serif': { fuente: 'Abril Fatface', texto: 'Lato', mayus: false, letras: 'serif ultra gruesa de alto contraste, estilo cartel clásico', cuerpo: 'sans-serif humanista' },
  'clean-geometric': { fuente: 'Poppins', texto: 'Inter', mayus: false, letras: 'sans-serif geométrica redonda, peso bold, minimalista', cuerpo: 'sans-serif neutra' },
};

const hex = (x) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x.trim()) ? x.trim().toUpperCase() : '');
const txt = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);

// Tipografía descrita para que cualquier generador la replique sin cargar fuentes.
function descripcionLetras(visual) {
  const c = visual && COMBOS[visual.tipografia_combo];
  if (!c) return '';
  const may = (visual.reglas && visual.reglas.mayus) === 'si' ? true : (visual.reglas && visual.reglas.mayus) === 'no' ? false : c.mayus;
  return `LETRAS DE LA MARCA (el generador no carga fuentes: descríbelas así en el prompt y úsalas en TODO texto que aparezca en pantalla): `
    + `títulos en ${c.letras}${may ? ', todo en MAYÚSCULAS' : ', en mayúsculas y minúsculas normales (no todo en mayúsculas)'} (tipo ${c.fuente}); `
    + `textos chicos en ${c.cuerpo} (tipo ${c.texto}). Mismas letras en todos los videos e imágenes, sin cambiarlas ni mezclar otras.`;
}

// Roles de color, reglas de texto, estilo de video y cierre estándar elegidos en el ADN.
function reglasEstilo(visual) {
  if (!visual) return '';
  const l = [];
  const r = visual.roles || {};
  const roles = [['fondo', 'fondo'], ['acento', 'acento (resaltados y botón)'], ['texto', 'color del texto'], ['boton', 'texto del botón']]
    .map(([k, n]) => (hex(r[k]) ? `${n} ${hex(r[k])}` : '')).filter(Boolean);
  if (roles.length) l.push(`Roles de color de la marca: ${roles.join('; ')}.`);
  const rg = visual.reglas || {};
  if (rg.boton === 'recto') l.push('Los botones y etiquetas llevan esquinas rectas (sin redondear).');
  else if (rg.boton === 'redondeado') l.push('Los botones y etiquetas son redondeados (tipo píldora).');
  const v = visual.video || {};
  if (['rapido', 'medio', 'calmado'].includes(v.ritmo)) l.push(`Ritmo de los videos de la marca: ${{ rapido: 'rápido, con cortes cada 1.5 a 2.5 segundos', medio: 'medio, con cortes cada 3 a 4 segundos', calmado: 'calmado y elegante, con planos más largos y movimientos suaves' }[v.ritmo]}.`);
  if (txt(v.evitar, 300)) l.push(`Evita siempre en los videos de esta marca: ${txt(v.evitar, 300)}.`);
  const ci = visual.cierre || {};
  const cierre = [txt(ci.frase, 80) && `frase «${txt(ci.frase, 80)}»`, txt(ci.cta, 40) && `botón «${txt(ci.cta, 40)}»`, txt(ci.link, 80) && `link ${txt(ci.link, 80)}`].filter(Boolean);
  if (cierre.length) l.push(`Cierre estándar de los videos (por defecto, si el anuncio no pide otro): ${cierre.join(', ')}.`);
  return l.join('\n');
}

module.exports = { COMBOS, descripcionLetras, reglasEstilo };
