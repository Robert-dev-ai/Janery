import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/services/api';
import { Creditos } from './creditos';

/** Antes un doble clic creaba dos solicitudes de crédito: aprobadas las dos, la persona recibía el préstamo dos veces. */
describe('Créditos: solicitar', () => {
  const ruta = `${environment.apiBaseUrl}/creditos/letras/solicitudes`;
  let http: HttpTestingController;
  let pantalla: Creditos;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    pantalla = TestBed.runInInjectionContext(() => new Creditos());
    Object.assign(pantalla, { modalidad: 'NORMAL', importe: 300, plazo: 3, origenEncaje: 'CREDITO' });
  });

  const solicitar = () => (pantalla as unknown as { solicitar(): void }).solicitar();
  const enviando = () => (pantalla as unknown as { enviando(): boolean }).enviando();

  it('un doble clic envía una sola solicitud, con clave de idempotencia', () => {
    solicitar();
    solicitar();
    const peticiones = http.match(ruta);
    expect(peticiones.length).toBe(1);
    expect(peticiones[0].request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(enviando()).toBeTrue();

    peticiones[0].flush({ id: 7 });
    expect(enviando()).toBeFalse();
  });

  it('si falla, reintentar usa la misma clave; tras un éxito, la siguiente solicitud lleva otra', () => {
    solicitar();
    const primera = http.expectOne(ruta);
    primera.flush({ codigo: 'X', mensaje: 'Sin conexión' }, { status: 503, statusText: 'No disponible' });
    expect(enviando()).toBeFalse();

    solicitar();
    const reintento = http.expectOne(ruta);
    expect(reintento.request.headers.get('Idempotency-Key')).toBe(primera.request.headers.get('Idempotency-Key'));
    reintento.flush({ id: 7 });

    Object.assign(pantalla, { importe: 300, plazo: 3, origenEncaje: 'CREDITO' });
    solicitar();
    expect(http.expectOne(ruta).request.headers.get('Idempotency-Key')).not.toBe(primera.request.headers.get('Idempotency-Key'));
  });
});

describe('Créditos: ventanas', () => {
  async function crear() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const api = TestBed.inject(ApiService);
    const credito = { estado: 'ACTIVO', modalidad: null, letrasAtrasadas: 0, moraPendiente: 0, tasaMora: 0, tasaDesgravamen: 0, cuotasPagadas: [1], encaje: 0, aprobaciones: [] };
    const cuota = (numero: number) => ({ numero, vencimiento: '2027-02-15', total: 30, pagado: 0, mora: 0, diasAtraso: 0 });
    spyOn(api, 'misCreditos').and.returnValue(of([
      { ...credito, id: 3, codigo: 'CL-3', familia: 'LETRAS', capitalPendiente: 50, totalPendiente: 60, cuotas: [cuota(1), cuota(2), cuota(3)] },
    ]) as never);
    spyOn(api, 'miCuenta').and.returnValue(of({ saldoDisponible: 100 }) as never);
    spyOn(api, 'misSolicitudesCupo').and.returnValue(of([]));
    spyOn(api, 'misAhorros').and.returnValue(of([]));
    spyOn(api, 'miPerfil').and.returnValue(of(null) as never);
    spyOn(api, 'productosCredito').and.returnValue(of({ perfil: 'SOCIO', letras: [], cupoUtilizado: 0, cupoDisponible: 100, emergenteInteres: 1, emergenteDesgravamen: 1 }) as never);
    const fixture = TestBed.createComponent(Creditos);
    const e = fixture.nativeElement as HTMLElement;
    const asentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await asentar();
    const pulsar = async (texto: string, dentro: Element = e) => {
      [...dentro.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!.click();
      await asentar();
    };
    const escribir = async (selector: string, valor: string, evento = 'input') => {
      const campo = e.querySelector<HTMLInputElement>(selector)!;
      campo.value = valor;
      campo.dispatchEvent(new Event(evento));
      await asentar();
    };
    return { api, e, pulsar, escribir };
  }

  it('pagar letras propone la próxima letra, no deja pasar de la deuda y lleva a Pagar', async () => {
    const { e, pulsar, escribir } = await crear();
    const ir = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar('Pagar letras');
    expect(e.querySelector<HTMLInputElement>('dialog input')!.value).toBe('30');
    await escribir('dialog input', '61');
    expect(e.querySelector<HTMLButtonElement>('dialog [type=submit]')!.disabled).toBeTrue();
    await escribir('dialog input', '30');
    await escribir('app-elegir-origen select', 'CUENTA', 'change');
    await pulsar('Continuar al pago');
    expect(ir).toHaveBeenCalledOnceWith('/app/pagar', { state: { concepto: 'C:3', importe: 30, medio: 'CUENTA' } });
  });

  it('desde el propio crédito abre la misma ventana, ya elegido', async () => {
    const { e, pulsar } = await crear();
    await pulsar('Pagar', e.querySelector('details .plegable-detalle')!);
    expect(e.querySelector<HTMLSelectElement>('dialog select')!.selectedOptions[0].textContent).toContain('CL-3');
    expect(e.querySelector<HTMLInputElement>('dialog input')!.value).toBe('30');
  });

  it('sin emergentes lo dice', async () => {
    const { e, pulsar } = await crear();
    await pulsar('Pagar emergente');
    expect(e.querySelector('dialog')!.textContent).toContain('No tiene créditos emergentes por pagar');
  });

  it('solicitar se completa y se confirma en la misma ventana', async () => {
    const { api, e, pulsar, escribir } = await crear();
    const pedir = spyOn(api, 'disponerCupo').and.returnValue(of({}) as never);
    await pulsar('Solicitar crédito');
    await escribir('dialog select', e.querySelectorAll<HTMLOptionElement>('dialog option')[1].value, 'change');
    await escribir('dialog input', '40');
    await pulsar('Solicitar', e.querySelector('dialog form')!);
    expect(pedir).toHaveBeenCalledOnceWith(40, null, jasmine.any(String));
    expect(e.querySelector('dialog')!.textContent).toContain('Solicitud enviada');
    expect(e.querySelector('dialog form')).toBeNull();
  });
});
