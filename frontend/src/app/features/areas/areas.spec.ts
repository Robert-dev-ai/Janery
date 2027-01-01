import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { Areas } from './areas';

describe('Mis cargos', () => {
  it('muestra las pantallas de cada cargo y su explicación solo al tocar la flechita', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    spyOn(TestBed.inject(ApiService), 'misAreas').and.returnValue(of([{ codigo: 'CAJA_CHICA', nombre: 'Caja chica', permisos: ['GESTIONAR_CAJA_CHICA'] }]) as never);
    const fixture = TestBed.createComponent(Areas);
    const e = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(e.querySelector('li a')!.getAttribute('href')).toBe('/areas/caja-chica');
    expect(e.textContent).not.toContain('Administra la caja chica');
    e.querySelector<HTMLButtonElement>('[aria-label="Qué es Caja chica"]')!.click();
    fixture.detectChanges();
    expect(e.textContent).toContain('Administra la caja chica');
  });
});
