// Lo que eslint-config-next agrega por encima de las reglas de Next y React:
// plugins extra (import, jsx-a11y), parsers y settings. Más lo que suma nuestro eslint.config.mjs.
// Este archivo es documentación, no se importa. 1 = warn, 2 = error.

// --- eslint-plugin-import ---
export const reglasImport = {
  // `export default () => …` o `export default {…}` sin nombre: complica el debug y el fast refresh.
  // Asigná a una constante con nombre y exportá esa.
  "import/no-anonymous-default-export": 1,
  // El plugin trae muchas más reglas, pero Next sólo prende esta.
  // Los settings de abajo existen para que el plugin resuelva los alias `@/…` de tsconfig.
};

// --- eslint-plugin-jsx-a11y (accesibilidad) ---
// Next prende sólo un subconjunto, todo en warn.
export const reglasA11y = {
  // <img> y <Image> sin `alt`. Decorativa → alt="".
  "jsx-a11y/alt-text": [1, { elements: ["img"], img: ["Image"] }],
  // Atributo aria-* que no existe (typo: aria-labeledby).
  "jsx-a11y/aria-props": 1,
  // Valor inválido para un aria-* (aria-hidden="si").
  "jsx-a11y/aria-proptypes": 1,
  // aria-* o role en elementos que no los admiten (<meta>, <script>, <html>…).
  "jsx-a11y/aria-unsupported-elements": 1,
  // role que exige ciertos aria-* y no los tiene (role="checkbox" sin aria-checked).
  "jsx-a11y/role-has-required-aria-props": 1,
  // aria-* que ese role no soporta.
  "jsx-a11y/role-supports-aria-props": 1,
};

// --- Configuración (no son reglas) ---
export const configuracion = {
  // Archivos que se lintean.
  files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
  languageOptions: {
    // JS con el parser de Babel de Next; TS/TSX con @typescript-eslint/parser (bloque "next/typescript").
    // Ojo: ese bloque sólo cambia el parser, NO prende reglas de typescript-eslint.
    // Para eso habría que agregar eslint-config-next/typescript a eslint.config.mjs.
    globals: "browser + node", // window, document, process, etc. no dan no-undef
  },
  settings: {
    react: { version: "detect" }, // eslint-plugin-react lee la versión de package.json
    // eslint-plugin-import: resuelve imports por node y por tsconfig (alias @/…).
    "import/resolver": { node: {}, typescript: { alwaysTryTypes: true } },
  },
  // Ignorados por default: .next/, out/, build/, next-env.d.ts (+ node_modules y .git).
};

// --- Lo que agrega nuestro eslint.config.mjs ---
export const nuestro = {
  // eslint-config-prettier: apaga las reglas de formato (comillas, espacios, punto y coma…)
  // para que no peleen con Prettier. Va después de nextVitals para pisarlas.
  prettier: "eslint-config-prettier/flat",
  // Además ignoramos coverage/ (lo genera Jest).
  ignores: [".next/**", "out/**", "build/**", "next-env.d.ts", "coverage/**"],
};
