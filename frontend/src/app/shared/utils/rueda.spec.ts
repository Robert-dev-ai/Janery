import { evitarCambiosConRueda } from './rueda';

describe('evitarCambiosConRueda', () => {
  let campo: HTMLInputElement;

  beforeAll(() => evitarCambiosConRueda(document));

  beforeEach(() => {
    campo = document.createElement('input');
    document.body.append(campo);
  });

  afterEach(() => campo.remove());

  function girarRueda(tipo: string, valor: string): WheelEvent {
    campo.type = tipo;
    campo.value = valor;
    campo.focus();
    expect(document.activeElement).toBe(campo);
    const evento = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    campo.dispatchEvent(evento);
    return evento;
  }

  it('quita la selección al campo numérico, conserva el valor y deja desplazar la página', () => {
    const evento = girarRueda('number', '25.50');

    expect(document.activeElement).not.toBe(campo);
    expect(campo.value).toBe('25.50');
    expect(evento.defaultPrevented).toBeFalse();
  });

  it('no toca los demás campos', () => {
    girarRueda('text', 'Ana');

    expect(document.activeElement).toBe(campo);
  });
});
