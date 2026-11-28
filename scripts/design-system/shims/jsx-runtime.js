// react/jsx-runtime sobre el React global (el bundle del sistema de diseño no importa nada).
const R = window.React;
export const Fragment = R.Fragment;
function crear(type, props, key, multiple) {
  const { children, ...rest } = props || {};
  if (key !== undefined) rest.key = key;
  if (children === undefined) return R.createElement(type, rest);
  return multiple
    ? R.createElement(type, rest, ...children)
    : R.createElement(type, rest, children);
}
export const jsx = (type, props, key) => crear(type, props, key, false);
export const jsxs = (type, props, key) => crear(type, props, key, true);
export const jsxDEV = jsx;
