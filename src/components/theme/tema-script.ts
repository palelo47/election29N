/** Compartido por servidor (layout) y cliente: no lleva "use client". */
export const CLAVE_TEMA = "tema";

/**
 * Script de arranque (va en <head>): fija data-theme en <html> antes de pintar, con la
 * preferencia guardada o, si no hay, la del sistema. Ver la guía de Next
 * "preventing-flash-before-hydration".
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("${CLAVE_TEMA}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
