import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService, Yo } from '../core/auth/auth';
import { AnuncioCabecera } from './anuncio-cabecera';

describe('AnuncioCabecera', () => {
  function crear(permisos: string[]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    TestBed.inject(AuthService).yo.set({ permisos, cargos: [] } as unknown as Yo);
    const fixture = TestBed.createComponent(AnuncioCabecera);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/anuncio')).flush({ texto: 'Reunión el sábado', fecha: null, letra: 'CLASICA' });
    fixture.detectChanges();
    return { fixture, http, elemento: fixture.nativeElement as HTMLElement };
  }

  it('muestra el aviso con su letra y solo quien puede publicar lo cambia', () => {
    const { elemento } = crear([]);
    expect(elemento.querySelector('.anuncio-texto')!.classList).toContain('letra-clasica');
    expect(elemento.querySelector('.anuncio-editar')).toBeNull();
    expect(elemento.querySelector('dialog')).toBeNull();
  });

  it('al pasar al otro panel el aviso sigue a la vista mientras responde el servidor', () => {
    const { fixture } = crear(['PUBLICAR_ANUNCIOS']);
    fixture.destroy();
    const otra = TestBed.createComponent(AnuncioCabecera);
    otra.detectChanges();
    expect((otra.nativeElement as HTMLElement).querySelector('.anuncio-texto')!.textContent).toBe('Reunión el sábado');
    expect(otra.componentInstance.sinAviso()).toBeFalse();
  });

  it('solo ofrece publicar cuando ya se sabe que no hay aviso', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(AnuncioCabecera);
    fixture.detectChanges();
    expect(fixture.componentInstance.sinAviso()).toBeFalse();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/anuncio')).flush({ texto: null, fecha: null, letra: null });
    expect(fixture.componentInstance.sinAviso()).toBeTrue();
  });

  it('al editar trae el texto y la letra actuales, ofrece cinco y publica la elegida', async () => {
    const { fixture, http, elemento } = crear(['PUBLICAR_ANUNCIOS']);
    elemento.querySelector<HTMLButtonElement>('.anuncio-editar')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const letras = elemento.querySelectorAll<HTMLInputElement>('input[type=radio]');
    expect(letras.length).toBe(5);
    expect(letras[1].checked).toBeTrue();
    expect(elemento.querySelector('textarea')!.value).toBe('Reunión el sábado');

    letras[2].click();
    elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
    const peticion = http.expectOne((r) => r.method === 'PUT');
    expect(peticion.request.body).toEqual({ texto: 'Reunión el sábado', letra: 'MANUSCRITA' });
    peticion.flush({ texto: 'Reunión el sábado', fecha: null, letra: 'MANUSCRITA' });
    fixture.detectChanges();
    expect(elemento.querySelector('.anuncio-texto')!.classList).toContain('letra-manuscrita');
    expect(elemento.querySelector('dialog')!.open).toBeFalse();
  });
});
