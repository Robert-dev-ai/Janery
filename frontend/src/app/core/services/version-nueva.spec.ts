import { Component, Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { archivoPrincipal, recargarSiHayVersionNueva, VersionNuevaService } from './version-nueva';

describe('recargarSiHayVersionNueva', () => {
  const falla = new TypeError('Failed to fetch dynamically imported module: https://x/chunk-A.js');

  beforeEach(() => sessionStorage.removeItem('janery.recarga'));
  afterAll(() => sessionStorage.removeItem('janery.recarga'));

  it('abre la página pedida con la versión nueva, sin recargar sin fin', () => {
    const abiertas: string[] = [];
    recargarSiHayVersionNueva({ error: falla, url: '/app/creditos' }, (u) => abiertas.push(u));
    recargarSiHayVersionNueva({ error: falla, url: '/app/creditos' }, (u) => abiertas.push(u));
    expect(abiertas).toEqual(['/app/creditos']);
  });

  it('otro error no recarga la página', () => {
    const abrir = jasmine.createSpy();
    recargarSiHayVersionNueva({ error: new Error('Cannot read properties of null'), url: '/app' }, abrir);
    expect(abrir).not.toHaveBeenCalled();
  });
});

@Component({ template: '' })
class Pantalla {}

let publicada = 'main-VIEJA.js';

@Injectable()
class VersionDePrueba extends VersionNuevaService {
  recargas = 0;
  protected override archivoActual(): string | null {
    return 'main-VIEJA.js';
  }
  protected override pedirPagina(): Promise<string> {
    return Promise.resolve(`<script src="${publicada}" type="module"></script>`);
  }
  protected override recargar(): void {
    this.recargas++;
  }
}

describe('VersionNuevaService', () => {
  const limpiar = () => sessionStorage.removeItem('janery.version-abierta');
  const unRato = () => new Promise((r) => setTimeout(r));

  beforeEach(() => {
    limpiar();
    TestBed.configureTestingModule({ providers: [VersionDePrueba, provideRouter([{ path: 'otra', component: Pantalla }])] });
  });
  afterAll(limpiar);

  it('reconoce el archivo principal de una página publicada y no el de desarrollo', () => {
    expect(archivoPrincipal('<script src="main-Q4UZVMBP.js" type="module">')).toBe('main-Q4UZVMBP.js');
    expect(archivoPrincipal('<script src="main.js" type="module">')).toBeNull();
  });

  it('al entrar con una versión vieja abre la nueva una sola vez', async () => {
    publicada = 'main-NUEVA.js';
    const servicio = TestBed.inject(VersionDePrueba);
    await unRato();
    await servicio.revisar();
    expect(servicio.recargas).toBe(1);
  });

  it('con la versión al día no recarga', async () => {
    publicada = 'main-VIEJA.js';
    const servicio = TestBed.inject(VersionDePrueba);
    await unRato();
    expect(servicio.recargas).toBe(0);
  });

  it('si la persona ya tocó algo, espera al siguiente cambio de pantalla', async () => {
    publicada = 'main-NUEVA.js';
    const servicio = TestBed.inject(VersionDePrueba);
    document.body.dispatchEvent(new Event('input', { bubbles: true }));
    await unRato();
    expect(servicio.recargas).toBe(0);
    await TestBed.inject(Router).navigateByUrl('/otra');
    expect(servicio.recargas).toBe(1);
  });
});
