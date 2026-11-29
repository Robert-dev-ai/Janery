/**
 * Evita que la rueda del ratón cambie un número sin querer: el navegador solo lo cambia si el campo está seleccionado,
 * así que se le quita la selección. El valor queda igual y la página se desplaza; las flechas siguen funcionando.
 */
export function evitarCambiosConRueda(documento: Document): void {
  documento.addEventListener(
    'wheel',
    ({ target }) => {
      if (target instanceof HTMLInputElement && target.type === 'number' && target === documento.activeElement) {
        target.blur();
      }
    },
    { capture: true, passive: true },
  );
}
