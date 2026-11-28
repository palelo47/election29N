// next/link fuera de Next: un <a> normal.
const R = window.React;
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- se descartan las props propias de next/link
export default function Link({ href, children, prefetch, replace, scroll, ...rest }) {
  return R.createElement("a", { href, ...rest }, children);
}
