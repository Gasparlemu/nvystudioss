// Genera el sitio desde data/proyectos.json: inicio (problemas y portafolio),
// motion graphics, una pagina por proyecto, paginas legales, 404 y sitemap. Sin dependencias, solo Node.
//
//   node _build/build.mjs
//
// Vercel lo corre en cada deploy (vercel.json), asi que sumar un proyecto es
// agregar su entrada en data/proyectos.json y sus capturas (_build/capturas.mjs).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anchoEm } from './lib/anchos.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8');
const escribir = (ruta, contenido) => {
  mkdirSync(dirname(join(RAIZ, ruta)), { recursive: true });
  writeFileSync(join(RAIZ, ruta), contenido);
};

const { sitio, inicio, motion, proyectos: todos, testimonios } = JSON.parse(leer('data/proyectos.json'));
const BASE = sitio.url.replace(/\/$/, '');
// Paginas de servicio (diseno web, carta digital QR): contenido en data/servicios.json.
const SERVICIOS = JSON.parse(leer('data/servicios.json')).paginas;
const HOY = new Date().toISOString().slice(0, 10);
const ANIO = new Date().getFullYear();
const MARCA = '<!-- GENERADO por _build/build.mjs desde data/proyectos.json. No editar a mano: se pisa en el proximo build. -->';

const ESTADOS = { 'lanzado': 'lanzado', 'en-desarrollo': 'en desarrollo', 'demo': 'demo' };
const FILTROS = [['todos', 'todos'], ['lanzado', 'lanzados'], ['en-desarrollo', 'en desarrollo'], ['demo', 'demos']];
const BOTON_SITIO = { 'lanzado': 'ver sitio', 'en-desarrollo': 'ver avance', 'demo': 'ver demo' };

// ---------- validacion: mejor fallar aca que publicar una pagina rota ----------
const slugs = new Set();
for (const p of todos) {
  for (const k of ['slug', 'nombre', 'rubro', 'anio', 'estado', 'url', 'resumen']) {
    if (!p[k]) throw new Error(`Proyecto "${p.slug || p.nombre || '?'}": falta el campo "${k}"`);
  }
  if (!/^[a-z0-9-]+$/.test(p.slug)) throw new Error(`Slug invalido "${p.slug}": solo minusculas, numeros y guiones`);
  if (slugs.has(p.slug)) throw new Error(`Slug repetido: "${p.slug}"`);
  if (!ESTADOS[p.estado]) throw new Error(`"${p.slug}": el estado "${p.estado}" no existe (usa lanzado, en-desarrollo o demo)`);
  if (p.estado === 'en-desarrollo' && p.avance && !(p.avance.porcentaje >= 0 && p.avance.porcentaje <= 100)) {
    throw new Error(`"${p.slug}": avance.porcentaje tiene que ir de 0 a 100`);
  }
  for (const k of ['colores', 'colores2']) {
    if (p[k] && !(Array.isArray(p[k]) && p[k].length === 4 && p[k].every((x) => /^#[0-9a-f]{6}$/i.test(x)))) {
      throw new Error(`"${p.slug}": ${k} tiene que ser una lista de 4 colores hex (oscuro, principal, claro, brillo)`);
    }
  }
  if (p.linea && !(Array.isArray(p.linea) && p.linea.length === 2 && p.linea.every((x) => /^#[0-9a-f]{6}$/i.test(x)))) {
    throw new Error(`"${p.slug}": linea tiene que ser una lista de 2 colores hex (izquierda, derecha)`);
  }
  if (p.logo && !((p.logo.imagen && p.logo.w && p.logo.h && p.logo.alto) || (p.logo.texto && p.logo.fuente && p.logo.tam))) {
    throw new Error(`"${p.slug}": logo necesita imagen + w + h + alto, o texto + fuente + tam`);
  }
  if (p.colores2 && !(p.corte > 0)) throw new Error(`"${p.slug}": con colores2 falta "corte" (letras del primer tramo)`);
  slugs.add(p.slug);
}

// Solo se publican los estados de sitio.estadosVisibles (por ahora, solo "lanzado").
// Los demas quedan en el JSON para sumarlos cambiando su estado o esa lista.
const VISIBLES = sitio.estadosVisibles || Object.keys(ESTADOS);
const proyectos = todos.filter((p) => VISIBLES.includes(p.estado));
const publicados = new Set(proyectos.map((p) => p.slug));
const testimoniosVisibles = testimonios.filter((t) => !t.proyecto || publicados.has(t.proyecto));

// Tarjetas del inicio: los casos tienen que ser proyectos publicados, las demos tienen
// que estar marcadas como demo y toda captura que se nombre tiene que existir.
const TIPOS_PROBLEMA = { webs: 'web', cartas: 'carta digital', motion: 'motion graphics' };
const porSlug = (slug) => todos.find((p) => p.slug === slug);
const vistaDe = (slug, cual = 'e1') => vistas(slug)[cual[0]]?.[Number(cual.slice(1)) - 1];
for (const [i, pr] of inicio.problemas.entries()) {
  const ref = `inicio.problemas[${i}]`;
  for (const k of ['tipo', 'problema', 'porque', 'solucion']) if (!pr[k]) throw new Error(`${ref}: falta el campo "${k}"`);
  if (!TIPOS_PROBLEMA[pr.tipo]) throw new Error(`${ref}: el tipo "${pr.tipo}" no existe (usa webs, cartas o motion)`);
  for (const s of [...(pr.despues || []), ...(pr.moviles || [])]) {
    if (!publicados.has(s)) throw new Error(`${ref}: "${s}" no es un proyecto publicado`);
  }
  for (const s of pr.despues || []) for (const v of pr.vistas || []) {
    if (!vistaDe(s, v)) throw new Error(`${ref}: falta la captura ${v} de "${s}"`);
  }
  for (const m of pr.demos || []) {
    if (porSlug(m.slug)?.estado !== 'demo') throw new Error(`${ref}: "${m.slug}" no es una demo del JSON`);
    if (!vistaDe(m.slug, m.vista)) throw new Error(`${ref}: falta la captura ${m.vista} de "${m.slug}" (corre _build/capturas.mjs)`);
  }
  if (pr.antes?.captura && !vistaDe(pr.antes.captura)) throw new Error(`${ref}: falta la captura de "${pr.antes.captura}"`);
  if (!pr.video && (!pr.foto || !vistaDe(pr.foto.slug, pr.foto.vista))) throw new Error(`${ref}: falta "foto" (la captura de la tarjeta) o no existe`);
}for (const f of inicio.muro) if (!existsSync(join(RAIZ, 'assets', 'img', 'portada', `${f}.webp`))) throw new Error(`inicio.muro: falta assets/img/portada/${f}.webp`);

// ---------- utilidades ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (i) => String(i + 1).padStart(2, '0');
const dominio = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const wa = (texto = sitio.whatsappTexto) => `https://wa.me/${sitio.whatsapp}?text=${encodeURIComponent(texto)}`;
const version = (ruta) => createHash('md5').update(readFileSync(join(RAIZ, ruta))).digest('hex').slice(0, 8);
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
const externo = 'target="_blank" rel="noopener noreferrer"';

const TRAZOS = {
  derecha: '<path d="M3.5 12h16m-6.5-6.5 6.5 6.5-6.5 6.5"/>',
  diagonal: '<path d="M6.5 17.5 17.5 6.5m-9.5 0h9.5V16"/>',
  arriba: '<path d="M12 20.5v-16m-6.5 6.5L12 4.5l6.5 6.5"/>',
  abajo: '<path d="M12 3.5v16m6.5-6.5L12 19.5 5.5 13"/>',
  izquierda: '<path d="M20.5 12h-16m6.5 6.5L4.5 12 11 5.5"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.9"/><circle cx="17.2" cy="6.8" r=".5" fill="currentColor"/>',
  linkedin: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16m0-8.2v.1m3.6 8.1v-5.5m0 2.6c0-1.6 1-2.7 2.3-2.7s2.2 1 2.2 2.7V16"/>',
  whatsapp: '<path d="M4.6 19.4l1.1-3.5a8 8 0 1 1 3 2.9z"/><path d="M9.3 8.9c.1 2.4 2.3 4.7 4.9 5l.9-1.2-1.6-.9-.8.6c-.8-.4-1.5-1.1-1.9-1.9l.6-.8-.9-1.6z"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
};
const icono = (nombre) => `<svg class="ico ico--${nombre}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false">${TRAZOS[nombre]}</svg>`;

// Lee las capturas que existan para un proyecto: e1..eN (escritorio) y m1..mN (celular).
function vistas(slug) {
  const dir = join(RAIZ, 'assets', 'img', 'trabajos', slug);
  const out = { e: [], m: [], og: false };
  if (!existsSync(dir)) return out;
  const archivos = readdirSync(dir);
  const anchos = (prefijo, ext) => archivos
    .filter((f) => f.startsWith(prefijo) && f.endsWith(ext))
    .map((f) => Number(f.slice(prefijo.length, -ext.length)))
    .filter(Boolean)
    .sort((a, b) => a - b);
  for (const tipo of ['e', 'm']) {
    for (let n = 1; n < 10; n++) {
      const avif = anchos(`${tipo}${n}-`, '.avif');
      const webp = anchos(`${tipo}${n}-`, '.webp');
      if (!avif.length && !webp.length) break;
      out[tipo].push({ base: `/assets/img/trabajos/${slug}/${tipo}${n}`, avif, webp, movil: tipo === 'm' });
    }
  }
  out.og = archivos.includes('og.jpg');
  return out;
}

function picture(v, { sizes, alt, carga = 'lazy' }) {
  const [w, h] = v.movil ? [780, 1688] : [1600, 1000];
  // ?v= con el hash del archivo: si una captura cambia, el navegador no muestra la vieja
  // que tenia guardada (las imagenes se guardan 7 dias, ver vercel.json).
  const url = (a, ext) => `${v.base}-${a}.${ext}?v=${version(`${v.base}-${a}.${ext}`.slice(1))}`;
  const set = (lista, ext) => lista.map((a) => `${url(a, ext)} ${a}w`).join(', ');
  const respaldo = v.webp.length ? url(v.webp.at(-1), 'webp') : url(v.avif.at(-1), 'avif');
  return '<picture>'
    + (v.avif.length ? `<source type="image/avif" srcset="${set(v.avif, 'avif')}" sizes="${sizes}">` : '')
    + (v.webp.length ? `<source type="image/webp" srcset="${set(v.webp, 'webp')}" sizes="${sizes}">` : '')
    + `<img src="${respaldo}" width="${w}" height="${h}" alt="${esc(alt)}" loading="${carga}" decoding="async">`
    + '</picture>';
}
const sinCaptura = (p) => `<div class="sin-captura" aria-hidden="true"><span>${esc(p.nombre)}</span></div>`;

// Parte un titulo en letras para que entren una por una. Cada palabra es su propia
// mascara y lleva su ancho (--w); cada letra lleva su posicion dentro de la palabra
// (--x, en em). Con eso el degradado se ve continuo en toda la palabra aunque cada
// letra sea su propia caja. El titulo que lo usa lleva aria-label con el texto entero.
// Con "corte", las letras desde esa posicion (sin contar espacios) usan el segundo color
// de la marca (nombres de dos tonos, como en el logo de Oncosur).
// "ajustes" ({ posicion: em }) corre una letra, y las que le siguen, para afinar un par.
function letras(texto, { degradado = false, desde = 0, corte = Infinity, ajustes = {} } = {}) {
  let n = desde;
  let k = 0;
  return texto.split(' ').map((palabra) => {
    let x = 0;
    const ls = [...palabra].map((ch) => {
      const i = k++;
      const extra = ajustes[i] || 0;
      x += extra;
      const estilo = `--n:${n++}${degradado ? `;--x:${x.toFixed(4)}` : ''}${extra ? `;margin-left:calc(${degradado ? '-.04em + ' : ''}${extra}em)` : ''}`;
      const s = `<span class="letra${i >= corte ? ' letra--b' : ''}" style="${estilo}">${esc(ch)}</span>`;
      x += anchoEm(ch);
      return s;
    }).join('');
    const clase = degradado ? ' palabra--degradado' : '';
    return `<span class="palabra${clase}"${degradado ? ` style="--w:${x.toFixed(4)}"` : ''} aria-hidden="true">${ls}</span>`;
  }).join(' ');
}


// Colores de marca de cada proyecto (sacados de su logo o su sitio) para pintar su nombre.
// Van como variables CSS: --m1..4 la paleta principal y --n1..4 la del segundo tramo.
const estiloMarca = (p) => [
  ...(p.colores || []).map((x, i) => `--m${i + 1}:${x}`),
  ...(p.colores2 || []).map((x, i) => `--n${i + 1}:${x}`),
].join(';');
// Dos colores planos de la marca para la linea de su reseña: "linea" en el JSON si esta,
// o el principal y el del segundo tramo (el claro, si la marca tiene uno solo). Sobre
// negro, un tono muy oscuro se cambia por el siguiente mas claro para que la linea se vea.
const luminancia = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const tonoVisible = (paleta, i) => (luminancia(paleta[i]) < 0.08 ? paleta[i + 1] : paleta[i]);
const coloresLinea = (p) => (!p ? null : p.linea || (p.colores
  ? [tonoVisible(p.colores, 1), p.colores2 ? tonoVisible(p.colores2, 1) : p.colores[2]]
  : null));
// Telon de la transicion al entrar a un proyecto: los colores de su nombre, de claro
// arriba a oscuro abajo. Si la marca tiene dos tonos (como Oncosur), mitad y mitad.
const tramoTelon = (pal) => `linear-gradient(176deg, ${pal[2]}, ${pal[1]} 55%, ${pal[0]})`;
const telon = (p) => (!p.colores ? '' : p.colores2
  ? `${tramoTelon(p.colores)} left / 50% 100% no-repeat, ${tramoTelon(p.colores2)} right / 50% 100% no-repeat`
  : tramoTelon(p.colores));
// El mismo corte para textos que no se parten en letras (la lista de trabajos).
function tramos(texto, corte) {
  if (!corte) return `<span class="tramo">${esc(texto)}</span>`;
  let k = 0;
  let i = 0;
  for (; i < texto.length; i++) {
    if (texto[i] === ' ') continue;
    if (k === corte) break;
    k++;
  }
  return `<span class="tramo">${esc(texto.slice(0, i))}</span><span class="tramo tramo--b">${esc(texto.slice(i))}</span>`;
}

// ---------- piezas comunes ----------
const CSS_V = version('assets/css/nvy.css');
const JS_V = version('assets/js/nvy.js');

function cabecera() {
  return `<header class="cab" data-cab>
  <a class="cab__logo" href="/" aria-label="Nvy Studios, inicio"><img src="/assets/brand/logo-nvy.png" width="540" height="195" alt="NVY Studios"></a>
  <button class="cab__menu" type="button" aria-expanded="false" aria-controls="menu" data-menu-boton><span data-menu-txt>menú</span></button>
</header>`;
}

// "contacto" baja a la seccion de la misma pagina si la tiene (inicio y trabajos);
// desde un proyecto o una legal, lleva a la del inicio.
function menu({ contacto = '/#contacto', waTexto, trabajos = '/#portafolio' } = {}) {
  const links = [['/', 'inicio'], [trabajos, 'trabajos'], ['/cartas', 'cartas digitales'], ['/motion-graphics', 'motion graphics'], [contacto, 'contacto']];
  const redes = [['instagram', sitio.instagram], ['linkedin', sitio.linkedin]].filter(([, u]) => u);
  return `<div class="menu" id="menu" role="dialog" aria-modal="true" aria-label="Menú" data-menu inert>
  <button class="menu__velo" type="button" tabindex="-1" aria-label="Cerrar menú" data-menu-cerrar></button>
  <div class="menu__panel">
  <nav class="menu__nav" aria-label="Principal">
    <ol class="menu__lista">
${links.map(([href, txt], i) => `      <li class="menu__item" style="--i:${i}"><a class="menu__link" href="${href}" data-menu-link><span class="menu__txt"><span>${txt}</span></span></a></li>`).join('\n')}
    </ol>
  </nav>
  <div class="menu__pie">
${redes.length ? `    <div class="menu__col"><span class="menu__lbl">redes</span>${redes.map(([n, u]) => `<a href="${esc(u)}" ${externo}>${n} ${icono('diagonal')}</a>`).join('')}</div>\n` : ''}    <div class="menu__col"><span class="menu__lbl">escribir</span><a href="mailto:${sitio.correo}">${sitio.correo}</a><a href="${wa(waTexto)}" ${externo}>whatsapp ${icono('diagonal')}</a></div>
    <div class="menu__col"><span class="menu__lbl">estudio</span><span>${esc(sitio.ciudad)}</span><a href="/terminos">términos y condiciones</a></div>
  </div>
  </div>
</div>`;
}

function pie() {
  return `<footer class="pie">
  <p class="pie__copy">© ${ANIO} Nvy Studios</p>
  <nav class="pie__legal" aria-label="Servicios"><a href="/diseno-web-valdivia">diseño web en Valdivia</a><a href="/carta-digital-qr">carta digital con QR</a></nav>
  <nav class="pie__legal" aria-label="Legal"><a href="/privacidad">privacidad</a><a href="/terminos">términos</a></nav>
  <a class="pie__arriba" href="#top" data-arriba>volver arriba ${icono('arriba')}</a>
</footer>`;
}

function layout({ titulo, descripcion, ruta, cuerpo, ld, og = {}, verificacion = false, indexar = true, aviso = '', claseBody = '', cortina = '', claro = false, contacto, waTexto, trabajos }) {
  const canonical = BASE + ruta;
  const ogImagen = og.imagen || `${BASE}/assets/brand/og-nvy.png`;
  const ogTitulo = esc(og.titulo || titulo);
  const ogDesc = esc(og.descripcion || descripcion);
  return `<!doctype html>
${MARCA}${aviso ? `\n${aviso}` : ''}
<html lang="es-CL" class="no-js"${cortina ? ` style="--cortina:${cortina}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="${indexar ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
<meta name="theme-color" content="${claro ? '#FFFFFF' : '#0B0B0C'}">
<meta name="author" content="Gaspar Quijada">
${verificacion ? `<!-- Verificacion de propiedad en Google Search Console.
     No quitar: si desaparece, Google revoca la verificacion del dominio. -->
<meta name="google-site-verification" content="qMeHLmhfhbZDGK7SI2YYOOThsJwS5k1eij4IBdaVsSo">
` : ''}<link rel="icon" href="/assets/brand/favicon.ico?v=${version('assets/brand/favicon.ico')}" sizes="32x32">
<link rel="icon" href="/assets/brand/favicon.svg?v=${version('assets/brand/favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/brand/apple-touch-icon.png?v=${version('assets/brand/apple-touch-icon.png')}">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="${og.tipo || 'website'}">
<meta property="og:site_name" content="NVY Studios">
<meta property="og:locale" content="es_CL">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${ogTitulo}">
<meta property="og:description" content="${ogDesc}">
<meta property="og:image" content="${ogImagen}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(og.alt || titulo)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${ogTitulo}">
<meta name="twitter:description" content="${ogDesc}">
<meta name="twitter:image" content="${ogImagen}">
<link rel="preload" href="/assets/fonts/inter-tight-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/nvy.css?v=${CSS_V}">
<script>(function(h){h.className='js'+('onpagereveal' in window?'':' sin-vt');try{var mm=function(q){return matchMedia(q).matches};if(mm('(max-width:720px), (hover:none)'))h.className+=' estatico'}catch(e){}addEventListener('pagereveal',function(e){window.__nvyVT=e.viewTransition||null});setTimeout(function(){if(!window.NVY)h.className='no-js'},4000)})(document.documentElement)</script>
<script defer src="/assets/vendor/lenis.min.js"></script>
<script defer src="/assets/js/nvy.js?v=${JS_V}"></script>
<script type="speculationrules">{"prerender":[{"where":{"selector_matches":"a[href^='/']:not([href^='//']):not([href$='.html']):not([href^='/cartas'])"},"eagerness":"moderate"}],"prefetch":[{"where":{"selector_matches":"a[href^='/cartas'], a[href^='https://www.nvystudios.cl/cartas']"},"eagerness":"moderate"}]}</script>
${ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>\n` : ''}</head>
<body id="top"${claseBody ? ` class="${claseBody}"` : ''}>
<a class="saltar" href="#contenido">saltar al contenido</a>
${cabecera()}
${menu({ contacto, waTexto, trabajos })}
${cuerpo}
${pie()}
</body>
</html>
`;
}

// ---------- datos estructurados ----------
const NEGOCIO = {
  '@type': 'ProfessionalService',
  '@id': `${BASE}/#business`,
  name: 'NVY Studios',
  description: sitio.descripcion,
  url: `${BASE}/`,
  logo: `${BASE}/assets/brand/logo-mark.png`,
  image: `${BASE}/assets/brand/og-nvy.png`,
  telephone: sitio.telefono,
  email: sitio.correo,
  currenciesAccepted: 'CLP',
  paymentAccepted: 'Transferencia bancaria',
  knowsLanguage: 'es-CL',
  founder: { '@type': 'Person', name: 'Gaspar Quijada', ...(sitio.linkedin ? { sameAs: [sitio.linkedin] } : {}) },
  ...(sitio.instagram ? { sameAs: [sitio.instagram] } : {}),
  address: { '@type': 'PostalAddress', addressLocality: 'Valdivia', addressRegion: 'Región de Los Ríos', addressCountry: 'CL' },
  areaServed: [
    { '@type': 'City', name: 'Valdivia' },
    { '@type': 'AdministrativeArea', name: 'Región de Los Ríos' },
    { '@type': 'Country', name: 'Chile' },
  ],
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: sitio.telefono, email: sitio.correo, availableLanguage: 'Spanish' },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Servicios de NVY Studios',
    itemListElement: [
      ['Web a medida', 'Sitio web diseñado y programado desde cero, sin plantillas, pensado primero para celular. Entrega en 5 a 14 días hábiles. Precio a cotizar por WhatsApp.'],
      ['Rediseño de webs', 'Se rehace desde cero una web vieja, lenta o difícil de cambiar, con las fotos y la información del negocio. Precio a cotizar por WhatsApp.'],
      ['Carta digital con QR para restaurantes', 'Carta en texto real que Google y la IA pueden leer, en varios idiomas en el mismo QR, con precios y platos agotados editables desde el celular. Precio a cotizar por WhatsApp.'],
    ].map(([name, description]) => ({ '@type': 'Offer', availability: 'https://schema.org/InStock', itemOffered: { '@type': 'Service', name, description } })),
  },
};

// ---------- secciones que comparten el inicio y trabajos ----------
const PASOS = [
  ['Análisis', 'yo', 'Parto entendiendo tu negocio: qué necesitas que haga tu web, a quién le habla y qué tiene que contar.'],
  ['Tu parte', 'tú', 'Respondes unas preguntas y me envías todo el material que la web necesite: logo, fotos, videos y textos. Mientras más claro y completo, mejor sale.'],
  ['Diseño', 'yo', 'Diseño la web a medida, sin plantillas, con la identidad de tu marca.'],
  ['Desarrollo', 'yo', 'La programo completa y la dejo funcionando en todos los dispositivos. Me encargo yo de todo.'],
];
function seccionProceso() {
  const pasos = PASOS.map(([t, quien, d], k) => `      <li class="paso${quien === 'tú' ? ' paso--tu' : ''}${k === 0 ? ' is-activo' : ''}">
        <button class="paso__abre" type="button" aria-expanded="${k === 0}" aria-label="${t}"></button>
        <span class="paso__quien">${quien === 'tú' ? 'de tu parte' : 'de mi parte'}</span>
        <div class="paso__cu"><h3 class="paso__t">${t}</h3><p class="paso__d">${d}</p></div>
      </li>`).join('\n');
  return `  <section class="proceso" id="proceso" aria-labelledby="proceso-titulo">
    <h2 class="titulo-seccion" id="proceso-titulo" aria-label="Proceso" data-reveal="letras">${letras('Proceso')}</h2>
    <ol class="pasos">
${pasos}
    </ol>
  </section>`;
}

// Trabajos, sobre mi y testimonios: estan en /trabajos y en la parte negra del inicio.
function seccionTrabajos() {
  const obras = proyectos.map((p, i) => {
    const v = vistas(p.slug);
    const portada = v.e[0];
    return `      <li class="obra" data-estado="${p.estado}">
        <a class="obra__link" href="/trabajos/${p.slug}">
          <span class="obra__nombre${p.colores ? ' marca' : ''}"${p.colores ? ` style="${estiloMarca(p)}"` : ''}><span>${tramos(p.nombre, p.corte)}</span></span>
          <span class="obra__rubro">${esc(p.rubro)}</span>
          <span class="obra__anio">${p.anio}</span>
          <span class="obra__estado">${ESTADOS[p.estado]}</span>
          <span class="obra__flecha">${icono('derecha')}</span>
        </a>
        <div class="obra__media"><div class="obra__media-in">
          <a class="obra__foto" href="/trabajos/${p.slug}" tabindex="-1">${portada ? `<div class="mac">${picture(portada, { sizes: '(min-width: 900px) 48vw, 92vw', alt: `Portada del sitio de ${p.cliente || p.nombre}` })}</div>` : sinCaptura(p)}</a>
          <div class="obra__info">
            <p class="obra__resumen">${esc(p.resumen.split(/(?<=\.)\s/)[0])}</p>
            <a class="obra__ver" href="/trabajos/${p.slug}" tabindex="-1">ver proyecto ${icono('derecha')}</a>
          </div>
        </div></div>
      </li>`;
  }).join('\n');

  // Vista previa fija a la derecha de la lista (escritorio): cambia al pasar el mouse por una fila.
  const vistasPrevias = proyectos.map((p, i) => {
    const portada = vistas(p.slug).e[0];
    return `      <figure class="pv${i === 0 ? ' is-activo' : ''}">
        <div class="pv__img">${portada ? `<div class="mac">${picture(portada, { sizes: '(min-width: 900px) 40vw, 1px', alt: '' })}</div>` : sinCaptura(p)}</div>
        <figcaption>${esc(p.rubro)} · ${p.anio} · ${ESTADOS[p.estado]}</figcaption>
      </figure>`;
  }).join('\n');

  // Los filtros solo aparecen si hay mas de un estado publicado.
  const estados = new Set(proyectos.map((p) => p.estado));
  const filtros = estados.size < 2 ? '' : `        <div class="filtros" role="group" aria-label="Filtrar por estado">
${FILTROS.filter(([valor]) => valor === 'todos' || estados.has(valor)).map(([valor, txt]) => `          <button class="ctrl" type="button" data-filtro="${valor}" aria-pressed="${valor === 'todos'}">${txt}</button>`).join('\n')}
        </div>
`;

  return `  <section class="trabajos" id="trabajos" data-vista="lista" aria-labelledby="trabajos-titulo">
    <div class="trabajos__cab">
      <h2 class="titulo-seccion" id="trabajos-titulo" aria-label="Trabajos" data-reveal="letras">${letras('Trabajos')}</h2>
      <div class="trabajos__ctrl">
${filtros}        <div class="vistas" role="group" aria-label="Cambiar vista">
          <button class="ctrl" type="button" data-vista="lista" aria-pressed="true">lista</button><span aria-hidden="true">|</span><button class="ctrl" type="button" data-vista="grilla" aria-pressed="false">grilla</button>
        </div>
      </div>
    </div>
    <p class="solo-lector" aria-live="polite" data-anuncio></p>
    <div class="obras__cols" aria-hidden="true"><span>proyecto</span><span>rubro</span><span>año</span><span>estado</span></div>
    <div class="obras__wrap">
    <ol class="obras" data-obras data-vista="lista">
${obras}
    </ol>
    <div class="obras__pv" aria-hidden="true">
${vistasPrevias}
    </div>
    </div>
  </section>`;
}

function seccionSobre() {
  return `  <section class="sobre" id="sobre-mi" aria-labelledby="sobre-titulo">
    <h2 class="titulo-seccion" id="sobre-titulo" aria-label="Sobre mí" data-reveal="letras">${letras('Sobre mí')}</h2>
    <div class="sobre__texto">
      <p class="sobre__lead" data-scroll-texto>${sitio.sobreMi.split(' ').map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ')}</p>
${sitio.sobreMiExtra ? `      <p class="sobre__extra" data-reveal="texto">${esc(sitio.sobreMiExtra)}</p>
` : ''}${sitio.linkedin || sitio.instagram ? `      <p class="sobre__redes">${[['instagram', sitio.instagram], ['linkedin', sitio.linkedin]].filter(([, u]) => u).map(([n, u]) => `<a href="${esc(u)}" ${externo}>${n} ${icono('diagonal')}</a>`).join('')}</p>\n` : ''}    </div>
  </section>`;
}

function seccionTestimonios(cuantos = Infinity) {
  const citas = testimoniosVisibles.slice(0, cuantos).map((t) => {
    const linea = coloresLinea(proyectos.find((p) => p.slug === t.proyecto));
    return `      <li class="cita${linea ? ' cita--marca' : ''}"${linea ? ` style="--l1:${linea[0]};--l2:${linea[1]}"` : ''}>
        <blockquote class="cita__txt" data-reveal="texto"><p>“${esc(t.texto)}”</p></blockquote>
        <p class="cita__autor"><strong>${esc(t.nombre)}</strong><span>${esc(t.cargo)}</span></p>
      </li>`;
  }).join('\n');

  return `  <section class="testimonios" aria-labelledby="testimonios-titulo">
    <h2 class="titulo-seccion" id="testimonios-titulo" aria-label="Testimonios" data-reveal="letras">${letras('Testimonios')}</h2>
    <ol class="citas">
${citas}
    </ol>
  </section>`;
}

function seccionContacto(texto) {
  return `  <section class="contacto" id="contacto" aria-labelledby="contacto-titulo">
    <h2 class="contacto__titulo" id="contacto-titulo" aria-label="¿Conversamos?" data-reveal="letras" style="--em:${anchoEm('¿Conversamos?').toFixed(3)}">${letras('¿Conversamos?', { degradado: true })}</h2>
    <div class="contacto__fila">
      <a class="boton" href="${wa(texto)}" ${externo}>escribir por whatsapp ${icono('diagonal')}</a>
      <a class="contacto__dato" href="mailto:${sitio.correo}">${sitio.correo}</a>
      <span class="contacto__dato">${esc(sitio.ciudad)}</span>
    </div>
  </section>`;
}

// ---------- inicio: los problemas del cliente y como se resuelven ----------
// Las palabras suben cada una en su mascara (en una pregunta larga, letra por letra
// seria un desfile de casi 50 letras).
const palabras = (texto) => texto.split(' ').map((w, i) => `<span class="palabra" aria-hidden="true"><span class="letra" style="--n:${i * 2}">${esc(w)}</span></span>`).join(' ');

const videoHtml = (preload) => {
  const v = motion.video;
  return `<video src="${v.archivo}?v=${version(v.archivo.slice(1))}" poster="${v.portada}?v=${version(v.portada.slice(1))}" width="1080" height="1920" muted loop playsinline preload="${preload}" aria-label="${esc(v.titulo)}"></video>`;
};

function paginaInicio() {
  const fotoCaso = (v, alt, sizes) => `<div class="ba__img">${picture(v, { sizes, alt })}</div>`;
  const figura = (lbl, media, pie, clase = '') => `<figure class="ba${clase}">${lbl ? `<span class="ba__lbl">${lbl}</span>` : ''}${media}${pie ? `<figcaption>${pie}</figcaption>` : ''}</figure>`;
  const verProyecto = (p) => `<span>${esc(p.nombre)}</span><a href="/trabajos/${p.slug}">ver proyecto ${icono('derecha')}</a>`;

  const tarjetas = inicio.problemas.map((pr, i) => {
    const id = `problema-${i + 1}`;
    const figs = [];
    if (pr.antes) {
      const caso = porSlug(pr.despues[0]);
      figs.push(pr.antes.captura
        ? figura('antes', fotoCaso(vistaDe(pr.antes.captura), `Sitio anterior de ${caso.cliente || caso.nombre}`, '(min-width: 1100px) 30vw, 92vw'), esc(pr.antes.nota || ''))
        : figura('antes', `<div class="ba__vacio"><p>${esc(pr.antes.texto)}</p></div>`, ''));
    }
    // "vistas" (opcional) muestra varias capturas del caso; la etiqueta y el link van solo en la primera.
    for (const s of pr.despues || []) {
      const p = porSlug(s);
      (pr.vistas || ['e1']).forEach((v, k) => {
        figs.push(figura(k ? '' : pr.antes ? 'después' : 'caso real', fotoCaso(vistaDe(s, v), `Sitio de ${p.cliente || p.nombre} hecho por NVY Studios`, '(min-width: 1100px) 30vw, 92vw'), k ? '' : verProyecto(p)));
      });
    }
    for (const s of pr.moviles || []) {
      const p = porSlug(s);
      figs.push(figura('celular', fotoCaso(vistas(s).m[0], `Sitio de ${p.cliente || p.nombre} en celular`, '(min-width: 1100px) 16vw, 44vw'), verProyecto(p), ' ba--movil'));
    }
    // Varias vistas seguidas de la misma demo: la etiqueta y el link van solo en la primera.
    (pr.demos || []).forEach((m, k) => {
      const p = porSlug(m.slug);
      const v = vistaDe(m.slug, m.vista);
      const repetida = k > 0 && pr.demos[k - 1].slug === m.slug;
      figs.push(figura(repetida ? '' : 'demo', fotoCaso(v, `Demo de NVY Studios: ${p.nombre}, ${p.rubro}`, v.movil ? '(min-width: 1100px) 12vw, 44vw' : '(min-width: 1100px) 30vw, 92vw'),
        repetida ? '' : `<span>${esc(p.nombre)} · demo</span><a href="${esc(p.url)}" ${externo}>ver demo ${icono('diagonal')}</a>`, v.movil ? ' ba--movil' : ''));
    });
    // El video no se descarga hasta que apretan el boton: la portada es solo una imagen.
    if (pr.video) figs.push(figura('caso real', `<div class="ba__img" data-video>${videoHtml('none')}<button class="boton mg__sonido" type="button" data-video-sonido>ver video</button></div>`, `<span>${esc(motion.video.ficha[0][1])}</span><a href="/motion-graphics">ver más ${icono('derecha')}</a>`, ' ba--video'));
    const mensaje = `Hola Gaspar, vi tu web. Tengo este problema: "${pr.problema}" ¿Me puedes cotizar ${{ cartas: 'una carta digital', motion: 'un video' }[pr.tipo] || 'una web'}?`;
    // La captura de la tarjeta: en un MacBook si es de escritorio, en un telefono si es de celular.
    const vf = pr.video ? { movil: true } : vistaDe(pr.foto.slug, pr.foto.vista);
    const demo = !pr.video && porSlug(pr.foto.slug).estado === 'demo' ? '<span class="prob__demo">demo</span>' : '';
    const visual = pr.video
      ? `<span class="prob__tira" aria-hidden="true">${motion.video.cuadros.map((c) => `<img src="${c}?v=${version(c.slice(1))}" width="270" height="480" alt="" loading="lazy" decoding="async">`).join('')}<span class="prob__play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.6.6 0 0 0 .92.5l10.6-6.8a.6.6 0 0 0 0-1L8.92 4.7A.6.6 0 0 0 8 5.2z"/></svg></span><span class="prob__dura">${esc(motion.video.duracion)}</span></span>`
      : `<span class="prob__foto${vf.movil ? ' prob__foto--movil' : ''}" aria-hidden="true">${picture(vf, { sizes: vf.movil ? '(min-width: 1100px) 9vw, 22vw' : '(min-width: 1100px) 22vw, 46vw', alt: '' })}${demo}</span>`;
    return `      <article class="prob" data-tipo="${pr.tipo}" style="--o:${i * 2}">
        <p class="prob__tipo">${TIPOS_PROBLEMA[pr.tipo]}</p>
        <h3 class="prob__t"><button class="prob__abre" type="button" id="${id}-t" aria-expanded="false" aria-controls="${id}">“${esc(pr.problema)}”</button></h3>
        <span class="prob__mas" aria-hidden="true">${icono('mas')}</span>
        ${visual}
      </article>
      <div class="prob__panel" id="${id}" role="region" aria-labelledby="${id}-t" data-tipo="${pr.tipo}" style="--o:${i * 2 + 1}">
        <div class="prob__in"><div class="prob__cuerpo">
          <div class="prob__texto">
            <p class="prob__lbl">por qué te cuesta clientes</p>
            <p class="prob__p">${esc(pr.porque)}</p>
            <p class="prob__lbl">cómo lo resolvemos</p>
            <p class="prob__p">${esc(pr.solucion)}</p>
            ${pr.caso ? `<p class="prob__caso">${esc(pr.caso)}</p>` : ''}
            <a class="boton" href="${wa(mensaje)}" ${externo}>cotizar por whatsapp ${icono('diagonal')}</a>
          </div>
          <div class="prob__figs${figs.every((f) => f.includes('ba--movil')) ? ' prob__figs--moviles' : ''}" style="--n:${figs.length}">${figs.join('')}</div>
        </div></div>
      </div>`;
  }).join('\n');

  const filtros = [['todos', 'todos'], ['webs', 'webs'], ['cartas', 'cartas'], ['motion', 'motion graphics']]
    .map(([valor, txt]) => `<button class="ctrl" type="button" data-filtro-prob="${valor}" aria-pressed="${valor === 'todos'}">${txt}</button>`).join('');

  const preguntas = inicio.preguntas.map(([q, r]) => `      <details class="faq__item">
        <summary><span>${esc(q)}</span><span class="faq__mas" aria-hidden="true">${icono('mas')}</span></summary>
        <div class="faq__r"><p>${esc(r)}</p></div>
      </details>`).join('\n');

  // Muro de la portada: 7 columnas de 6 capturas de los trabajos, en diagonal. Cada
  // columna lleva sus fotos dos veces seguidas: la cinta sube media columna (CSS) y
  // vuelve al inicio sin que se note el salto.
  const urlMuro = (f) => `/assets/img/portada/${f}.webp?v=${version(`assets/img/portada/${f}.webp`)}`;
  const muro = Array.from({ length: 7 }, (_, c) => {
    const fotos = Array.from({ length: 6 }, (_, f) => inicio.muro[(2 + c * 6 + f * 3 + c) % inicio.muro.length]);
    return `<div class="muro__col">${[...fotos, ...fotos].map((f) => `<div class="muro__foto"><img src="${urlMuro(f)}" alt="" width="640" height="400" decoding="async" fetchpriority="low"></div>`).join('')}</div>`;
  }).join('');

  const cuerpo = `<main id="contenido">
  <section class="pregunta" aria-labelledby="pregunta-titulo">
    <div class="muro" aria-hidden="true" data-muro>${muro}</div>
    <h1 class="pregunta__h1" id="pregunta-titulo" aria-label="${esc(inicio.pregunta)}" data-reveal="letras">${palabras(inicio.pregunta)}</h1>
    <div class="pregunta__pie">
      <p class="pregunta__bajada">${esc(inicio.bajada)}</p>
      <div class="pregunta__acciones">
        <a class="boton" href="#problemas">ver problemas que resolvemos ${icono('abajo')}</a>
        <a class="enlace" href="#portafolio">ver trabajos ${icono('derecha')}</a>
      </div>
    </div>
  </section>

  <section class="problemas" id="problemas" aria-labelledby="problemas-titulo">
    <div class="problemas__cab">
      <h2 class="titulo-seccion" id="problemas-titulo" aria-label="Problemas" data-reveal="letras">${letras('Problemas')}</h2>
      <div class="filtros" role="group" aria-label="Filtrar problemas">${filtros}</div>
    </div>
    <p class="problemas__sub">Toca el que se parezca al tuyo.</p>
    <div class="probs" data-probs>
${tarjetas}
    </div>
  </section>

${seccionProceso()}

  <div class="zona-negra" data-zona-negra>
  <section class="portafolio" id="portafolio" aria-labelledby="portafolio-titulo">
    <h2 class="portafolio__marca" id="portafolio-titulo" aria-label="Nvy Studios, portafolio" data-reveal="letras" data-tarde style="--em:${(anchoEm('Nvy Studios') + JUNTA_ST).toFixed(4)};--em-max:${(anchoEm('Studios') + JUNTA_ST).toFixed(4)}">${letras('Nvy Studios', { degradado: true, ajustes: { 4: JUNTA_ST } })}</h2>
    <p class="portafolio__sub">portafolio</p>
  </section>

${seccionTrabajos()}
  <section class="otros" aria-labelledby="otros-lbl" style="${estiloOtros()}">
    <p class="otros__lbl" id="otros-lbl">también hacemos</p>
    <ul class="otros__lista">
${inicio.otros.map(([href, n, t, c]) => `      <li class="otro"><a class="otro__link" href="${href}" style="--grad-azul:var(--brillo), linear-gradient(176deg, ${c[0]} 12%, ${c[1]} 46%, ${c[2]} 74%, ${c[3]} 100%);--tono:${c[2]}">
        <span class="otro__nombre" aria-label="${esc(n)}" data-reveal="letras">${letras(n, { degradado: true })}</span>
        <span class="otro__pie"><span class="otro__txt">${esc(t)}</span><span class="otro__ir">ver más ${icono('derecha')}</span></span>
      </a></li>`).join('\n')}
    </ul>
  </section>
  <div class="zn-cola" aria-hidden="true"></div>
  </div>

${seccionSobre()}

${seccionTestimonios()}

  <section class="faq" id="preguntas" aria-labelledby="faq-titulo">
    <h2 class="titulo-seccion" id="faq-titulo" aria-label="Preguntas frecuentes" data-reveal="letras">${letras('Preguntas')}</h2>
    <div class="faq__lista">
${preguntas}
    </div>
    <div class="faq__visor" aria-live="polite"><p class="faq__visor-q"></p><p class="faq__visor-r"></p><a class="boton" href="${wa(inicio.whatsappTexto)}" ${externo}>preguntar otra cosa ${icono('diagonal')}</a></div>
  </section>

${seccionContacto(inicio.whatsappTexto)}
</main>`;

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      NEGOCIO,
      { '@type': 'WebSite', '@id': `${BASE}/#website`, url: `${BASE}/`, name: 'NVY Studios', inLanguage: 'es-CL', publisher: { '@id': `${BASE}/#business` } },
      {
        '@type': 'FAQPage', '@id': `${BASE}/#preguntas`, inLanguage: 'es-CL',
        mainEntity: inicio.preguntas.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      },
    ],
  };

  return layout({
    titulo: sitio.titulo,
    descripcion: sitio.descripcion,
    ruta: '/',
    og: { titulo: sitio.titulo, descripcion: sitio.ogDescripcion, alt: 'NVY Studios: webs a medida y cartas digitales, Valdivia, Chile' },
    verificacion: true,
    ld,
    cuerpo,
    claseBody: 'pag-inicio',
    claro: true,
    contacto: '#contacto',
    waTexto: inicio.whatsappTexto,
    trabajos: '#portafolio',
  });
}

// ---------- trabajos (el portafolio) ----------
// La "S" y la "t" de Studios se tocan justo en el borde. Con el espaciado de la portada
// la t se montaba 0.0035 em sobre la S (medido sobre el dibujo real de la fuente a 1000 px).
const JUNTA_ST = 0.0035;
// "Tambien hacemos": todos los nombres al mismo tamaño, el del mas largo (en celular,
// el de su palabra mas larga, porque ahi cada palabra va en su linea).
const estiloOtros = () => {
  const nombres = inicio.otros.map(([, n]) => n);
  const em = Math.max(...nombres.map((n) => anchoEm(n)));
  const emMax = Math.max(...nombres.flatMap((n) => n.split(' ').map((w) => anchoEm(w))));
  return `--em:${em.toFixed(4)};--em-max:${emMax.toFixed(4)}`;
};

function paginaMotion() {
  const v = motion.video;
  const url = `${BASE}/motion-graphics`;
  // El nombre del cliente va con sus colores, como en la pagina de su proyecto.
  const marca = porSlug(v.marcaDe);
  const antes = v.titulo.replace(v.marca, '').trim();
  const corte = v.marca.replace(/ /g, '').length - (marca.nombre.length - marca.corte);
  const cuerpo = `<main id="contenido">
  <section class="portada" aria-labelledby="portada-titulo">
    <h1 class="portada__h1" id="portada-titulo" aria-label="Motion graphics. ${esc(motion.bajada)}">
      <span class="portada__marca" style="--em:${anchoEm('Motion graphics').toFixed(4)};--em-max:${anchoEm('graphics').toFixed(4)}">${letras('Motion graphics', { degradado: true })}</span>
      <span class="portada__bajada">${motion.bajada.split(' · ').map((t) => `<span>${esc(t)}</span>`).join('')}</span>
    </h1>
  </section>

  <section class="mg" aria-labelledby="mg-titulo">
    <div class="mg__marco" data-video="auto">
      ${videoHtml('none')}
      <button class="boton mg__sonido" type="button" data-video-sonido>ver con sonido</button>
    </div>
    <div class="mg__info">
      <p class="mg__lbl">primer trabajo</p>
      <h2 class="mg__titulo" id="mg-titulo" aria-label="${esc(v.titulo)}" data-reveal="letras">${letras(antes)} <span class="marca" style="${estiloMarca(marca)}">${letras(v.marca, { degradado: true, desde: antes.length, corte })}</span></h2>
      <p class="mg__txt">${esc(v.resumen)}</p>
      <dl class="ficha mg__ficha">
${v.ficha.map(([dt, dd]) => `        <div class="ficha__item"><dt>${esc(dt)}</dt><dd>${esc(dd)}</dd></div>`).join('\n')}
      </dl>
    </div>
  </section>

  <section class="filas" aria-labelledby="mg-hacemos">
    <h2 class="titulo-seccion" id="mg-hacemos" aria-label="Qué hacemos" data-reveal="letras">${letras('Qué hacemos')}</h2>
    <ul class="filas__lista">
${motion.servicios.map(([n, t]) => `      <li class="fila"><span class="fila__nombre">${esc(n)}</span><span class="fila__txt">${esc(t)}</span></li>`).join('\n')}
    </ul>
  </section>

${seccionContacto(motion.whatsappTexto)}
</main>`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Service', '@id': `${url}#servicio`, name: 'Motion graphics', url, description: motion.descripcion, provider: { '@id': `${BASE}/#business` }, areaServed: 'CL' },
      { '@type': 'VideoObject', name: v.titulo, description: v.resumen, thumbnailUrl: `${BASE}${v.portada}`, contentUrl: `${BASE}${v.archivo}`, uploadDate: v.fecha, duration: v.duracionIso, creator: { '@id': `${BASE}/#business` }, inLanguage: 'es-CL' },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${BASE}/` },
        { '@type': 'ListItem', position: 2, name: 'Motion graphics', item: url },
      ] },
    ],
  };
  return layout({
    titulo: motion.titulo,
    descripcion: motion.descripcion,
    ruta: '/motion-graphics',
    og: { alt: 'Motion graphics de NVY Studios, Valdivia, Chile' },
    ld,
    cuerpo,
    claseBody: 'pag-motion',
    cortina: tramoTelon(motion.colores),
    contacto: '#contacto',
    waTexto: motion.whatsappTexto,
  });
}

// ---------- paginas de servicio (/diseno-web-valdivia, /carta-digital-qr) ----------
// Mismo lenguaje que /motion-graphics: titulo gigante, filas y contacto.
// "[FALTA DATO ...]" se pinta en amarillo para revisarlo antes de publicar.
const conFaltas = (t) => esc(t).replace(/\[FALTA DATO[^\]]*\]/g, (m) => `<mark class="falta">${m}</mark>`);
const faltas = [];
const seccionFilas = (id, titulo, filas, nota = '') => `  <section class="filas" aria-labelledby="${id}">
    <h2 class="titulo-seccion" id="${id}" aria-label="${esc(titulo)}" data-reveal="letras">${letras(titulo)}</h2>
${nota ? `    <p class="filas__lbl">${conFaltas(nota)}</p>\n` : ''}    <ul class="filas__lista">
${filas.map(([n, t]) => `      <li class="fila"><span class="fila__nombre">${esc(n)}</span><span class="fila__txt">${conFaltas(t)}</span></li>`).join('\n')}
    </ul>
  </section>`;
const seccionTexto = (parrafos) => `  <section class="serv-texto">
${parrafos.map((t) => `    <p>${conFaltas(t)}</p>`).join('\n')}
  </section>`;

function paginaServicio(sv) {
  const url = BASE + sv.ruta;
  const id = sv.ruta.slice(1);
  const todo = JSON.stringify(sv);
  const n = (todo.match(/\[FALTA DATO/g) || []).length;
  if (n) faltas.push(`${sv.ruta} (${n})`);
  const palabraLarga = sv.marca.split(' ').sort((a, b) => anchoEm(b) - anchoEm(a))[0];
  const casos = sv.casos.map(([href, nombre, txt]) => `      <li class="fila"><a class="fila__link" href="${href}"><span class="fila__nombre">${esc(nombre)}</span><span class="fila__txt">${conFaltas(txt)}</span>${icono('derecha')}</a></li>`).join('\n');
  const preguntas = sv.preguntas.map(([q, r]) => `      <details class="faq__item">
        <summary><span>${esc(q)}</span><span class="faq__mas" aria-hidden="true">${icono('mas')}</span></summary>
        <div class="faq__r"><p>${conFaltas(r)}</p></div>
      </details>`).join('\n');
  const cuerpo = `<main id="contenido">
  <section class="portada" aria-labelledby="portada-titulo">
    <h1 class="portada__h1" id="portada-titulo" aria-label="${esc(sv.marca)} ${esc(sv.bajada.replace(' · ', ' en '))}">
      <span class="portada__marca" style="--em:${anchoEm(sv.marca).toFixed(4)};--em-max:${anchoEm(palabraLarga).toFixed(4)}">${letras(sv.marca, { degradado: true })}</span>
      <span class="portada__bajada">${sv.bajada.split(' · ').map((t) => `<span>${esc(t)}</span>`).join('')}</span>
    </h1>
  </section>

${seccionTexto(sv.intro)}

${seccionFilas(`${id}-problema`, 'El problema', sv.problemas)}

${seccionFilas(`${id}-solucion`, 'Cómo lo resolvemos', sv.solucion)}

${sv.proceso ? seccionProceso() : seccionFilas(`${id}-pasos`, sv.pasosTitulo, sv.pasos)}

${seccionTexto(sv.detalle)}

  <section class="filas" aria-labelledby="${id}-casos">
    <h2 class="titulo-seccion" id="${id}-casos" aria-label="${esc(sv.casosTitulo)}" data-reveal="letras">${letras(sv.casosTitulo)}</h2>
${sv.casosNota ? `    <p class="filas__lbl">${conFaltas(sv.casosNota)}</p>\n` : ''}    <ul class="filas__lista">
${casos}
    </ul>
  </section>
${sv.testimonios ? `\n${seccionTestimonios()}\n` : ''}
  <section class="faq" id="preguntas" aria-labelledby="faq-titulo">
    <h2 class="titulo-seccion" id="faq-titulo" aria-label="Preguntas frecuentes" data-reveal="letras">${letras('Preguntas')}</h2>
    <div class="faq__lista">
${preguntas}
    </div>
    <div class="faq__visor" aria-live="polite"><p class="faq__visor-q"></p><p class="faq__visor-r"></p><a class="boton" href="${wa(sv.waTexto)}" ${externo}>preguntar otra cosa ${icono('diagonal')}</a></div>
  </section>

  <p class="serv-cruce"><a class="enlace" href="${sv.cruce[0]}">${esc(sv.cruce[1])} ${icono('derecha')}</a></p>

${seccionContacto(sv.waTexto)}
</main>`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Service', '@id': `${url}#servicio`, name: sv.servicio, serviceType: sv.servicio, url, description: sv.descripcion, provider: { '@id': `${BASE}/#business` },
        areaServed: [{ '@type': 'City', name: 'Valdivia' }, { '@type': 'AdministrativeArea', name: 'Región de Los Ríos' }, { '@type': 'Country', name: 'Chile' }], inLanguage: 'es-CL' },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${BASE}/` },
        { '@type': 'ListItem', position: 2, name: sv.migas, item: url },
      ] },
    ],
  };
  return layout({
    titulo: sv.titulo,
    descripcion: sv.descripcion,
    ruta: sv.ruta,
    og: { alt: `${sv.servicio}, NVY Studios, Valdivia, Chile` },
    ld,
    cuerpo,
    claseBody: sv.clase,
    cortina: sv.colores ? tramoTelon(sv.colores) : '',
    contacto: '#contacto',
    waTexto: sv.waTexto,
  });
}

// ---------- pagina de proyecto ----------
function paginaProyecto(p, i) {
  const v = vistas(p.slug);
  const sig = proyectos[(i + 1) % proyectos.length];
  const nombre = p.cliente || p.nombre;
  const ficha = [
    ['rubro', p.rubro],
    ['año', p.anio],
    ['estado', ESTADOS[p.estado]],
    p.estado === 'demo' ? ['tipo', 'maqueta conceptual'] : p.plan ? ['plan', p.plan] : null,
  ].filter(Boolean);

  const avance = p.estado === 'en-desarrollo' && p.avance ? `
        <div class="avance" style="--pct:${p.avance.porcentaje}">
          <p class="avance__txt"><span>${esc(p.avance.fase)}</span><span>${p.avance.porcentaje}%</span></p>
          <div class="avance__barra" role="progressbar" aria-label="Avance del proyecto" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.avance.porcentaje}"><span></span></div>
        </div>` : '';

  const piezas = [];
  if (v.e[0]) piezas.push(`    <figure class="gal gal--ancha"><div class="mac">${picture(v.e[0], { sizes: '(min-width: 1400px) 1320px, 94vw', alt: `Portada del sitio de ${nombre} en escritorio`, carga: 'eager' })}</div><figcaption>escritorio</figcaption></figure>`);
  if (v.m.length) piezas.push(`    <figure class="gal gal--moviles"><div class="gal__moviles" style="--n:${v.m.length}">${v.m.map((m, k) => `<div class="iphone">${picture(m, { sizes: '(min-width: 900px) 24vw, 42vw', alt: `Vista ${k + 1} del sitio de ${nombre} en celular` })}</div>`).join('')}</div><figcaption>celular</figcaption></figure>`);
  if (v.e.length > 1) piezas.push(`    <div class="gal gal--dos">${v.e.slice(1).map((e, k) => `<figure><div class="mac">${picture(e, { sizes: '(min-width: 900px) 46vw, 94vw', alt: `Sección ${k + 2} del sitio de ${nombre} en escritorio` })}</div></figure>`).join('')}</div>`);
  if (!piezas.length) piezas.push(`    <figure class="gal gal--ancha">${sinCaptura(p)}</figure>`);

  const cuerpo = `<main id="contenido" class="proyecto">
  <header class="proyecto__cab">
    <a class="volver" href="/#portafolio">${icono('izquierda')} trabajos</a>
    <h1 class="proyecto__titulo${p.colores ? ' marca' : ''}" aria-label="${esc(p.nombre)}" data-reveal="letras" style="--em:${anchoEm(p.nombre).toFixed(3)};--em-max:${Math.max(...p.nombre.split(' ').map((w) => anchoEm(w))).toFixed(3)}${p.colores ? `;${estiloMarca(p)}` : ''}">${letras(p.nombre, { degradado: true, corte: p.corte })}</h1>
    <dl class="ficha">
${ficha.map(([dt, dd]) => `      <div class="ficha__item"><dt>${dt}</dt><dd>${esc(dd)}</dd></div>`).join('\n')}
    </dl>
  </header>

  <section class="proyecto__intro" aria-label="Sobre el proyecto">
    <p class="proyecto__resumen" data-reveal="texto">${esc(p.resumen)}</p>
    <div class="proyecto__acciones">${avance}
      <a class="boton" href="${esc(p.url)}" ${externo}>${BOTON_SITIO[p.estado]} ${icono('diagonal')}</a>
      <span class="proyecto__dominio">${esc(dominio(p.url))}</span>
    </div>
  </section>

  <section class="galeria" aria-label="Capturas del sitio">
${piezas.join('\n')}
  </section>

  <nav class="siguiente" aria-label="Siguiente proyecto">
    <a class="siguiente__link" href="/trabajos/${sig.slug}" aria-label="Siguiente proyecto: ${esc(sig.nombre)}">
      <span class="siguiente__lbl">siguiente proyecto ${icono('derecha')}</span>
      <span class="siguiente__nombre${sig.colores ? ' marca' : ''}" data-reveal="letras" style="--em:${anchoEm(sig.nombre).toFixed(3)};--em-max:${Math.max(...sig.nombre.split(' ').map((w) => anchoEm(w))).toFixed(3)}${sig.colores ? `;${estiloMarca(sig)}` : ''}">${letras(sig.nombre, { degradado: true, corte: sig.corte })}</span>
      <span class="siguiente__rubro">${esc(sig.rubro)}</span>
    </a>
  </nav>
</main>`;

  const url = `${BASE}/trabajos/${p.slug}`;
  const imagen = v.og ? `${BASE}/assets/img/trabajos/${p.slug}/og.jpg` : `${BASE}/assets/brand/og-nvy.png`;
  const tipo = p.estado === 'demo' ? 'Maqueta web' : 'Sitio web';
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CreativeWork',
        '@id': `${url}#trabajo`,
        name: `${tipo}: ${nombre}`,
        url,
        description: p.descripcion || p.resumen,
        image: imagen,
        dateCreated: String(p.anio),
        inLanguage: 'es-CL',
        genre: 'Diseño y desarrollo web',
        about: p.rubro,
        creator: { '@id': `${BASE}/#business` },
        ...(p.estado !== 'demo' ? { sameAs: [p.url] } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${BASE}/` },
          { '@type': 'ListItem', position: 2, name: 'Trabajos', item: `${BASE}/#portafolio` },
          { '@type': 'ListItem', position: 3, name: p.nombre, item: url },
        ],
      },
    ],
  };

  const titulo = p.estado === 'demo'
    ? `${p.nombre} — Maqueta web para ${p.rubro} · NVY Studios`
    : `${p.nombre} — Diseño web para ${p.rubro} · NVY Studios`;

  return layout({
    titulo,
    descripcion: p.descripcion || p.resumen,
    ruta: `/trabajos/${p.slug}`,
    og: { tipo: 'article', imagen, alt: `Portada del sitio de ${nombre}` },
    ld,
    cuerpo,
    claseBody: 'pag-proyecto',
    cortina: telon(p),
  });
}

// ---------- paginas legales ----------
const LEGALES = [
  {
    archivo: 'privacidad',
    titulo: 'Política de Privacidad — NVY Studios',
    descripcion: 'Cómo NVY Studios trata los datos personales de quienes contactan el estudio, conforme a la Ley 19.628 y la Ley 21.719 de Chile.',
    ogDescripcion: 'Cómo trato los datos personales de quienes contactan el estudio.',
    h1: 'Política de Privacidad',
    actualizado: '25 de julio de 2026',
    lastmod: '2026-07-25',
  },
  {
    archivo: 'terminos',
    titulo: 'Términos y Condiciones — NVY Studios',
    descripcion: 'Condiciones bajo las que NVY Studios presta servicios de diseño y desarrollo web: pagos, plazos, cambios, propiedad intelectual y mantención.',
    ogDescripcion: 'Condiciones de servicio: pagos, plazos, cambios, propiedad intelectual y mantención.',
    h1: 'Términos y Condiciones',
    actualizado: '25 de julio de 2026',
    lastmod: '2026-07-25',
  },
];

function paginaLegal(l) {
  const fuente = leer(`_build/legales/${l.archivo}.html`).replace(/\r\n/g, '\n');
  const aviso = (fuente.match(/^<!--[\s\S]*?-->/) || [''])[0];
  const contenido = fuente.slice(aviso.length).trim().split('\n').map((x) => `      ${x}`).join('\n');
  const cuerpo = `<main id="contenido" class="legal">
  <header class="legal__cab">
    <a class="volver" href="/">${icono('izquierda')} inicio</a>
    <p class="legal__lbl">legal</p>
    <h1 class="legal__titulo" data-reveal="mascara"><span>${esc(l.h1)}</span></h1>
    <p class="legal__fecha">Última actualización: ${esc(l.actualizado)}</p>
  </header>
  <div class="legal__cuerpo">
${contenido}
  </div>
</main>`;
  return layout({
    titulo: l.titulo,
    descripcion: l.descripcion,
    ruta: `/${l.archivo}`,
    og: { tipo: 'article', descripcion: l.ogDescripcion },
    aviso,
    cuerpo,
    claseBody: 'pag-legal',
  });
}

function pagina404() {
  const cuerpo = `<main id="contenido" class="no-existe">
  <p class="no-existe__lbl">error 404</p>
  <h1 class="no-existe__titulo" data-reveal="mascara"><span>Esta página no existe.</span></h1>
  <p class="no-existe__txt">Puede que el link esté mal escrito o que la página se haya movido.</p>
  <a class="boton" href="/#portafolio">ver trabajos ${icono('derecha')}</a>
</main>`;
  return layout({ titulo: 'Página no encontrada — NVY Studios', descripcion: 'Esta página no existe.', ruta: '/404', indexar: false, cuerpo, claseBody: 'pag-404' });
}

// ---------- sitemap ----------
function sitemap() {
  const urls = [
    [`${BASE}/`, HOY, '1.0'],
    [`${BASE}/cartas`, HOY, '0.9'],
    [`${BASE}/motion-graphics`, HOY, '0.9'],
    ...SERVICIOS.map((sv) => [BASE + sv.ruta, HOY, '0.9']),
    ...proyectos.map((p) => [`${BASE}/trabajos/${p.slug}`, HOY, '0.8']),
    ...LEGALES.map((l) => [`${BASE}/${l.archivo}`, l.lastmod, '0.3']),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, lastmod, prioridad]) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <priority>${prioridad}</priority>
  </url>`).join('\n')}
</urlset>
`;
}

// ---------- llms.txt (resumen para asistentes de IA: ChatGPT, Perplexity, Claude) ----------
function llms() {
  const lanzados = proyectos.filter((p) => p.estado === 'lanzado');
  const enCurso = proyectos.filter((p) => p.estado === 'en-desarrollo');
  const linea = (p) => `- [${p.nombre}](${BASE}/trabajos/${p.slug}): ${p.descripcion}`;
  return `# NVY Studios

> ${sitio.descripcion}

Estudio de diseño web independiente en ${sitio.ciudad}, a cargo de Gaspar Quijada. Cada sitio se diseña y programa a mano, sin plantillas ni WordPress, pensado primero para celular. Trabaja con negocios de todo Chile por WhatsApp y videollamada.

- Contacto: ${sitio.correo} · WhatsApp +${sitio.whatsapp}
- Rubros: ${sitio.rubros.join(', ')}

## Servicios

- [Diseño web a medida en Valdivia](${BASE}/diseno-web-valdivia): sitios diseñados desde cero; entrega en 5 a 14 días hábiles; pago 50 % al inicio y 50 % al publicar.
- [Carta digital con QR](${BASE}/carta-digital-qr) (demos en ${BASE}/cartas): cartas en texto real que Google y la IA pueden leer, en varios idiomas en el mismo QR, con precios y platos agotados editables desde el celular.
- [Motion graphics](${BASE}/motion-graphics): ${motion.descripcion}

## Trabajos publicados

${lanzados.map(linea).join('\n')}

## En desarrollo

${enCurso.map(linea).join('\n')}

## Optional

- [Términos y condiciones](${BASE}/terminos)
- [Política de privacidad](${BASE}/privacidad)
`;
}

// ---------- escritura ----------
escribir('index.html', paginaInicio());
escribir('motion-graphics/index.html', paginaMotion());
for (const sv of SERVICIOS) escribir(`${sv.ruta.slice(1)}/index.html`, paginaServicio(sv));
proyectos.forEach((p, i) => escribir(`trabajos/${p.slug}/index.html`, paginaProyecto(p, i)));
for (const l of LEGALES) escribir(`${l.archivo}.html`, paginaLegal(l));
escribir('404.html', pagina404());
escribir('sitemap.xml', sitemap());
escribir('llms.txt', llms());

// Borra paginas de proyectos que ya no se publican (solo las que genero este script).
const dirTrabajos = join(RAIZ, 'trabajos');
for (const d of readdirSync(dirTrabajos)) {
  const index = join(dirTrabajos, d, 'index.html');
  if (!publicados.has(d) && existsSync(index) && readFileSync(index, 'utf8').includes(MARCA)) {
    rmSync(join(dirTrabajos, d), { recursive: true, force: true });
    console.log(`  borrada pagina vieja: /trabajos/${d}`);
  }
}

const sinCapturas = proyectos.filter((p) => !vistas(p.slug).e.length).map((p) => p.slug);
console.log(`Listo: inicio, motion graphics, ${proyectos.length} proyectos, ${LEGALES.length} legales, 404 y sitemap.`);
if (faltas.length) console.log(`  OJO, falta completar [FALTA DATO] en: ${faltas.join(', ')}`);
if (sinCapturas.length) console.log(`  Sin capturas todavia: ${sinCapturas.join(', ')} (corre _build/capturas.mjs)`);
