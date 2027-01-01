import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Ayuda } from './ayuda';

@Component({ imports: [Ayuda], template: '<app-ayuda titulo="Liquidez" [segundos]="7">Caja sobre <strong>pasivos</strong></app-ayuda>' })
class Anfitrion {}

describe('Ayuda', () => {
  beforeEach(() => jasmine.clock().install());
  afterEach(() => jasmine.clock().uninstall());

  function crear() {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    const e = fixture.nativeElement as HTMLElement;
    return {
      texto: () => { fixture.detectChanges(); return e.querySelector('.ayuda-texto')?.textContent ?? null; },
      tocar: () => e.querySelector('button')!.click(),
    };
  }

  it('muestra la explicación solo los segundos indicados', () => {
    const { texto, tocar } = crear();
    expect(texto()).toBeNull();
    tocar();
    expect(texto()).toBe('Caja sobre pasivos');
    jasmine.clock().tick(6_999);
    expect(texto()).not.toBeNull();
    jasmine.clock().tick(1);
    expect(texto()).toBeNull();
  });

  it('otro toque la oculta, y al volver a abrirla cuenta desde cero', () => {
    const { texto, tocar } = crear();
    tocar();
    jasmine.clock().tick(5_000);
    tocar();
    expect(texto()).toBeNull();
    tocar();
    jasmine.clock().tick(5_000);
    expect(texto()).not.toBeNull();
  });
});
