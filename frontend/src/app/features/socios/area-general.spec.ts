import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ApiService } from '../../core/services/api';
import { AreaGeneral } from './area-general';

describe('Resumen caja', () => {
  it('muestra el dinero efectivo sin el fondo de reserva y abre y cierra el detalle de una persona', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const api = TestBed.inject(ApiService);
    const persona = { id: 1, nombre: 'Ana', cuenta: 'JAN-000001', socio: true, saldoCuenta: 5, ahorros: 0, creditosActivos: 0, capitalPendiente: 0, cuotasVencidas: 0 };
    spyOn(api, 'resumenGeneral').and.returnValue(of({ cajaPrincipal: 500, fondoReserva: 40, capitalPrestado: 0, creditosActivos: 0, ahorros: 0, saldosEnCuentas: 5, personasConCuenta: 1, gananciasAnio: 32 }) as never);
    spyOn(api, 'personasGeneral').and.returnValue(of({ contenido: [persona], pagina: 0, tamano: 20, total: 1 }) as never);
    spyOn(api, 'movimientosGeneral').and.returnValue(of({ contenido: [], pagina: 0, tamano: 20, total: 0 }) as never);
    spyOn(api, 'detalleGeneral').and.returnValue(of({ persona, creditos: [], ahorros: [], movimientos: [] }) as never);
    const fixture = TestBed.createComponent(AreaGeneral);
    const e = fixture.nativeElement as HTMLElement;
    const asentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await asentar();
    expect(e.textContent).toContain('Dinero efectivo$500.00');
    expect(e.textContent).toContain('Ganancias del año$32.00De todos los socios');
    expect(e.textContent).not.toContain('Fondo de reserva');

    [...e.querySelectorAll('button')].find((b) => b.textContent === 'Ver detalle')!.click();
    await asentar();
    expect(e.querySelector('dialog')!.open).toBeTrue();
    expect(e.querySelector('dialog h2')!.textContent).toBe('Ana · JAN-000001');
    e.querySelector<HTMLButtonElement>('dialog [aria-label=Cerrar]')!.click();
    await new Promise((listo) => setTimeout(listo, 50));
    await asentar();
    expect(e.querySelector('dialog')).toBeNull();
  });
});
