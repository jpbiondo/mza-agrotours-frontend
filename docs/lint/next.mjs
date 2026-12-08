// Reglas de @next/eslint-plugin-next (v16.2.9) tal como quedan activas en este repo.
// Vienen de eslint-config-next/core-web-vitals; este archivo es documentación, no se importa.
// 1 = warn, 2 = error. Para verlas en vivo: npx eslint --print-config src/lib/utils.ts
//
// Ojo: varias son del Pages Router (_document, next/head). Nosotros usamos App Router,
// así que nunca saltan, pero siguen encendidas.

export const reglasNext = {
  // --- Imágenes y fuentes (performance) ---

  // <img> pelado: usá <Image> de next/image (lazy, tamaños, formatos modernos).
  "@next/next/no-img-element": 1,
  // Google Fonts por <link> sin &display=: el texto queda invisible hasta que carga. Mejor next/font.
  "@next/next/google-font-display": 1,
  // <link> a fonts.gstatic.com sin rel="preconnect".
  "@next/next/google-font-preconnect": 1,
  // Fuente custom cargada en una sola página en vez de en el layout raíz. (Pages Router)
  "@next/next/no-page-custom-font": 1,

  // --- Scripts ---

  // <script src> sin async/defer: bloquea el render.
  "@next/next/no-sync-scripts": 2,
  // <Script> de next/script con código inline necesita `id` para que Next lo deduplique.
  "@next/next/inline-script-id": 2,
  // Google Analytics a mano: usá <Script> o @next/third-parties.
  "@next/next/next-script-for-ga": 1,
  // strategy="beforeInteractive" fuera de _document. (Pages Router)
  "@next/next/no-before-interactive-script-outside-document": 1,
  // <Script> dentro de next/head: no funciona ahí. (Pages Router)
  "@next/next/no-script-component-in-head": 2,
  // polyfill.io: Next ya trae los polyfills necesarios (y ese CDN quedó comprometido).
  "@next/next/no-unwanted-polyfillio": 1,

  // --- Navegación y estilos ---

  // <a href="/ruta"> a una página interna: usá <Link> para navegación client-side.
  "@next/next/no-html-link-for-pages": 2,
  // <link rel="stylesheet"> a mano: importá el CSS.
  "@next/next/no-css-tags": 1,

  // --- Componentes ---

  // Componente "use client" declarado async: sólo los server components pueden serlo.
  "@next/next/no-async-client-component": 1,
  // Typos en getStaticProps / getServerSideProps / getStaticPaths. (Pages Router)
  "@next/next/no-typos": 1,
  // Asignar a la variable `module`: rompe el bundler.
  "@next/next/no-assign-module-variable": 2,

  // --- <head> y _document (todas Pages Router) ---

  // <head> pelado: en App Router se usa `metadata` / generateMetadata.
  "@next/next/no-head-element": 1,
  // next/head importado en _document (va next/document).
  "@next/next/no-head-import-in-document": 2,
  // next/document importado fuera de _document.
  "@next/next/no-document-import-in-page": 2,
  // Más de un <Head> en _document.
  "@next/next/no-duplicate-head": 2,
  // <title> en el Head de _document: va por página.
  "@next/next/no-title-in-document-head": 1,
  // styled-jsx dentro de _document.
  "@next/next/no-styled-jsx-in-document": 1,
};
