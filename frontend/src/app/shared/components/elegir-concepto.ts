import { CurrencyPipe } from '@angular/common';
import { Component, input, model } from '@angular/core';

import { OpcionesPago } from '../../core/services/api';
import { nombreFamilia } from '../utils/etiquetas';
import { ModalidadPipe } from '../utils/modalidad.pipe';

/**
 * Qué se va a cobrar o pagar, en Ventanilla y en Pagar. Pedido del propietario (06/12/2026): lo principal (el crédito,
 * el ahorro, el aporte) en negrita y los detalles debajo. Una lista desplegable no admite negrita y en el celular se
 * salía de la pantalla; por eso son opciones a la vista, agrupadas como antes.
 *
 * valor: «C:<id>» un crédito, «A:<id>» un ahorro, APORTE_OBLIGATORIO, APORTE_PERSONAL, CAJA_CHICA o CUENTA.
 */
@Component({
  selector: 'app-elegir-concepto',
  imports: [CurrencyPipe, ModalidadPipe],
  template: `
    <div class="conceptos" role="radiogroup" [attr.aria-label]="titulo()">
      <p class="grupo">Créditos y letras</p>
      @for (c of opciones().creditos; track c.id) {
        <label class="concepto" [class.elegido]="valor() === 'C:' + c.id">
          <input type="radio" [name]="nombre()" [checked]="valor() === 'C:' + c.id" (change)="valor.set('C:' + c.id)" />
          <span>
            <strong>Crédito {{ c.codigo }} · {{ familia(c.familia) }}{{ c.modalidad ? ' ' + (c.modalidad | modalidad) : '' }}</strong>
            <!-- La letra es siempre de dólares enteros; si ya adelantó parte, se dice cuánto falta (06/12/2026). -->
            <small>
              @if (c.valorLetra && c.proximaLetra && c.proximaLetra !== c.valorLetra) {
                Letra {{ c.valorLetra | currency: 'USD' }} · <strong class="falta">faltan {{ c.proximaLetra | currency: 'USD' }}</strong> ·
              } @else if (c.proximaLetra) {
                Letra {{ c.proximaLetra | currency: 'USD' }} ·
              }
              Debe {{ c.totalPendiente | currency: 'USD' }}
            </small>
          </span>
        </label>
      } @empty {
        <p class="vacio-grupo">{{ sinCreditos() }}</p>
      }

      <p class="grupo">Ahorros</p>
      @for (a of opciones().ahorros; track a.id) {
        <label class="concepto" [class.elegido]="valor() === 'A:' + a.id">
          <input type="radio" [name]="nombre()" [checked]="valor() === 'A:' + a.id" (change)="valor.set('A:' + a.id)" />
          <span><strong>Ahorro «{{ a.nombre }}»</strong><small>Depósito al ahorro</small></span>
        </label>
      } @empty {
        <p class="vacio-grupo">{{ sinAhorros() }}</p>
      }

      <p class="grupo">Aportes de socio</p>
      @if (opciones().socio) {
        <label class="concepto" [class.elegido]="valor() === 'APORTE_OBLIGATORIO'">
          <input type="radio" [name]="nombre()" [checked]="valor() === 'APORTE_OBLIGATORIO'" (change)="valor.set('APORTE_OBLIGATORIO')" />
          <span><strong>Aporte mensual</strong><small>{{ opciones().aporteMensual | currency: 'USD' }} por mes</small></span>
        </label>
        <label class="concepto" [class.elegido]="valor() === 'APORTE_PERSONAL'">
          <input type="radio" [name]="nombre()" [checked]="valor() === 'APORTE_PERSONAL'" (change)="valor.set('APORTE_PERSONAL')" />
          <span><strong>Aporte personal</strong><small>El importe que quiera</small></span>
        </label>
        <label class="concepto" [class.elegido]="valor() === 'CAJA_CHICA'">
          <input type="radio" [name]="nombre()" [checked]="valor() === 'CAJA_CHICA'" (change)="valor.set('CAJA_CHICA')" />
          <span><strong>Caja chica</strong><small>{{ opciones().aporteCajaChica | currency: 'USD' }} por mes</small></span>
        </label>
      } @else {
        <p class="vacio-grupo">{{ noSocio() }}</p>
      }

      <p class="grupo">Cuenta principal</p>
      <label class="concepto" [class.elegido]="valor() === 'CUENTA'">
        <input type="radio" [name]="nombre()" [checked]="valor() === 'CUENTA'" (change)="valor.set('CUENTA')" />
        <span><strong>Cuenta principal</strong><small>Depósito a la cuenta</small></span>
      </label>
    </div>
  `,
  styles: `
    .conceptos { margin-bottom: 0.75rem; display: grid; gap: 0.375rem; }
    .grupo { margin: 0.5rem 0 0; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; color: var(--color-suave); }
    .grupo:first-child { margin-top: 0; }
    .concepto { margin: 0; display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.5rem 0.75rem; cursor: pointer;
      border: 1px solid var(--color-borde); border-radius: 0.5rem; background: var(--color-superficie); font-weight: 400; }
    .concepto.elegido { border-color: var(--color-primario); background: var(--color-primario-tenue); }
    .concepto strong { display: block; font-size: 0.875rem; font-weight: 700; color: var(--color-texto); }
    .concepto small { display: block; font-size: 0.8rem; color: var(--color-suave); }
    .concepto small .falta { display: inline; font-size: inherit; font-weight: 600; color: var(--color-texto); }
    input[type="radio"] { margin: 0.2rem 0 0; width: auto; flex: none; accent-color: var(--color-primario); }
    .vacio-grupo { margin: 0; font-size: 0.85rem; color: var(--color-suave); }
  `,
})
export class ElegirConcepto {
  readonly opciones = input.required<OpcionesPago>();
  readonly valor = model.required<string>();
  readonly titulo = input('Concepto');
  /** Nombre del grupo de opciones; distinto si hay dos en la misma página. */
  readonly nombre = input('concepto');
  readonly sinCreditos = input('No tiene créditos por pagar');
  readonly sinAhorros = input('No tiene ahorros abiertos');
  readonly noSocio = input('Solo para socios');

  protected familia(codigo: string): string {
    return nombreFamilia(codigo);
  }
}
