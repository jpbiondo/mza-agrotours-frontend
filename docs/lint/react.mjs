// Reglas de React activas en este repo: eslint-plugin-react (recommended) y
// eslint-plugin-react-hooks v7 (recommended, que ya incluye las del React Compiler).
// Vienen de eslint-config-next; este archivo es documentación, no se importa.
// 1 = warn, 2 = error. Para verlas en vivo: npx eslint --print-config src/lib/utils.ts

// --- eslint-plugin-react ---
export const reglasReact = {
  // Elemento de una lista sin `key`.
  "react/jsx-key": 2,
  // La misma prop dos veces en un JSX.
  "react/jsx-no-duplicate-props": 2,
  // Componente usado en JSX que no está importado ni declarado.
  "react/jsx-no-undef": 2,
  // `// algo` dentro de JSX se renderiza como texto: va {/* algo */}.
  "react/jsx-no-comment-textnodes": 2,
  // Marcan como "usadas" las variables que sólo aparecen en JSX, para que no salte no-unused-vars.
  "react/jsx-uses-react": 2,
  "react/jsx-uses-vars": 2,
  // Comillas, apóstrofes y > sueltos en texto JSX: escapalos (&quot; &apos;) o usá {"..."}.
  "react/no-unescaped-entities": 2,
  // Pasar `children` como prop en vez de anidarlo.
  "react/no-children-prop": 2,
  // `dangerouslySetInnerHTML` y `children` a la vez.
  "react/no-danger-with-children": 2,
  // Componente sin nombre visible en DevTools (típico de memo/forwardRef con flecha anónima).
  "react/display-name": 2,
  // APIs deprecadas de React (ReactDOM.render, componentWillMount, etc.).
  "react/no-deprecated": 2,
  // Legado de componentes de clase: casi nunca aplica en este repo.
  "react/no-direct-mutation-state": 2, // this.state.x = … en vez de setState
  "react/no-find-dom-node": 2,
  "react/no-is-mounted": 2,
  "react/no-render-return-value": 2, // usar el valor de ReactDOM.render
  "react/no-string-refs": 2, // ref="miRef"
  "react/require-render-return": 2, // render() sin return

  // Apagadas por eslint-config-next:
  "react/react-in-jsx-scope": 0, // el JSX transform nuevo no necesita `import React`
  "react/prop-types": 0, // los tipos los da TypeScript
  "react/no-unknown-property": 0, // choca con atributos válidos de Next/React 19
  "react/jsx-no-target-blank": 0, // los navegadores ya ponen noopener por default
};

// --- eslint-plugin-react-hooks ---
export const reglasHooks = {
  // Las dos clásicas.
  // Hooks sólo en el nivel superior de componentes o de otros hooks: nada de if/loops/callbacks.
  "react-hooks/rules-of-hooks": 2,
  // Dependencias faltantes o de más en useEffect/useMemo/useCallback.
  "react-hooks/exhaustive-deps": 1,

  // Las del React Compiler. Si alguna salta, el compilador no optimiza ese componente.
  // setState sincrónico dentro de un useEffect (render en cascada).
  // Por eso los hooks derivan el "cargando" de una clave en vez de setear en el efecto.
  "react-hooks/set-state-in-effect": 2,
  // setState directo durante el render (loop infinito).
  "react-hooks/set-state-in-render": 2,
  // Leer o escribir ref.current durante el render: sólo en efectos o handlers.
  "react-hooks/refs": 2,
  // Mutar props, state o valores ya renderizados (arrays/objetos) en vez de copiar.
  "react-hooks/immutability": 2,
  // Reasignar o mutar variables de módulo/globales durante el render.
  "react-hooks/globals": 2,
  // Funciones impuras en el render (Date.now(), Math.random()…): dan resultados distintos cada vez.
  "react-hooks/purity": 2,
  // Componente declarado dentro de otro: se re-monta en cada render y pierde el estado.
  "react-hooks/static-components": 2,
  // useMemo mal usado (callback async, sin return, etc.).
  "react-hooks/use-memo": 2,
  // Un useMemo/useCallback manual cuyas deps no coinciden con lo que infiere el compilador.
  "react-hooks/preserve-manual-memoization": 2,
  // try/catch alrededor de JSX: no atrapa errores de render, usá un error boundary.
  "react-hooks/error-boundaries": 2,
  // Librería que el compilador no puede memoizar. Caso típico acá: form.watch() de RHF → usá useWatch.
  "react-hooks/incompatible-library": 1,
  // Sintaxis que el compilador no soporta (eval, with…).
  "react-hooks/unsupported-syntax": 1,
  // Errores de configuración del compilador y de su opción `gating`.
  "react-hooks/config": 2,
  "react-hooks/gating": 2,
};
