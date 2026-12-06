import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';

import { ApiService, Pagina, SolicitudDeposito } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { DialogoService } from '../../shared/components/dialogo';
import { Estado } from '../../shared/components/estado';
import { Paginador } from '../../shared/components/paginador';
import { mensajeDeError } from '../../shared/utils/errores';
import { Comprobantes } from './comprobantes';

@Component({
  selector: 'app-solicitudes-deposito',
  imports: [Comprobantes, CurrencyPipe, DatePipe, Estado, FormsModule, Paginador],
  template: `
    @if (!incrustado()) { <h1>Depósitos y pagos por confirmar</h1> }
    <p class="suave">Confirme solo cuando el dinero ya se recibió: en ese momento entra a la cuenta de la persona y a la caja principal. En un pago, entra a la cuenta de cada beneficiario y se paga cada cosa de la lista; si una no se puede pagar, no se confirma nada.</p>
    <div class="herramientas">
      <label>Estado
        <select [ngModel]="estado()" (ngModelChange)="filtrar($event)">
          <option value="PENDIENTE">Por confirmar</option>
          <option value="CONFIRMADA">Confirmados</option>
          <option value="RECHAZADA">Rechazados</option>
          <option value="CANCELADA">Cancelados</option>
          <option value="">Todos</option>
        </select>
      </label>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }
    @if (datos(); as d) {
      @if (d.total === 0) {
        <p class="vacio">No hay depósitos ni pagos en este estado.</p>
      } @else {
        <div class="tabla">
          <table>
            <thead><tr><th scope="col">Código</th><th scope="col">Fecha</th><th scope="col">Titular</th><th scope="col">Cuenta</th><th scope="col" class="num">Importe</th><th scope="col">Medio</th><th scope="col">Comprobante</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
            <tbody>
              @for (s of d.contenido; track s.id) {
                <tr>
                  <td class="codigo">{{ s.codigo }}</td>
                  <td>{{ s.fecha | date: 'short' : 'America/Guayaquil' }}</td>
                  <td>
                    {{ s.titular }}
                    @if (s.pago) {
                      <ul class="suave m-0 pl-4 text-sm">
                        @for (d of s.destinos; track $index) { <li>{{ d.descripcion }}: {{ d.importe | currency: 'USD' }}</li> }
                      </ul>
                    }
                  </td>
                  <td>{{ s.numeroCuenta }}</td>
                  <td class="num">{{ s.importe | currency: 'USD' }}</td>
                  <td>{{ s.medio === 'EFECTIVO' ? 'Efectivo' : 'Transferencia' }}</td>
                  <td><app-comprobantes tipo="DEPOSITO" [referenciaId]="s.id" /></td>
                  <td><app-estado [valor]="s.estado" /></td>
                  <td class="acciones">
                    @if (s.estado === 'PENDIENTE') {
                      <button type="button" (click)="confirmar(s)">Confirmar recepción</button>
                      <button type="button" class="peligro" (click)="rechazar(s)">Rechazar</button>
                    } @else {
                      {{ s.motivo ?? '' }}
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-paginador [pagina]="d.pagina" [tamano]="d.tamano" [total]="d.total" (cambiar)="cargar($event)" />
      }
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }
  `,
})
export class SolicitudesDeposito implements OnInit {
  /** Dentro de otra página (Solicitudes o Ventanilla), sin su propio título. */
  readonly incrustado = input(false);

  private readonly api = inject(ApiService);
  private readonly dialogo = inject(DialogoService);

  protected readonly estado = signal('PENDIENTE');
  protected readonly datos = signal<Pagina<SolicitudDeposito> | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  constructor() {
    alCambiar(() => this.cargar(this.datos()?.pagina ?? 0));
  }

  ngOnInit(): void {
    this.cargar(0);
  }

  protected filtrar(estado: string): void {
    this.estado.set(estado);
    this.cargar(0);
  }

  protected cargar(pagina: number): void {
    this.api.solicitudesDeposito(this.estado() || null, pagina).subscribe({
      next: (d) => this.datos.set(d),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected async confirmar(s: SolicitudDeposito): Promise<void> {
    const destino = s.pago ? `Se pagarán las ${s.destinos.length} cosas de la lista.` : 'Entrarán a su cuenta y a la caja principal.';
    if (await this.dialogo.confirmar(`¿Confirma que recibió ${s.importe} USD de ${s.titular}? ${destino}`, 'Confirmar recepción')) {
      this.ejecutar(this.api.confirmarDeposito(s.id), s.pago ? 'Pago confirmado: se pagó cada cosa de la lista.' : 'Depósito confirmado.');
    }
  }

  protected async rechazar(s: SolicitudDeposito): Promise<void> {
    const motivo = await this.dialogo.pedirTexto(`Motivo del rechazo a ${s.titular}:`, 'Rechazar');
    if (motivo) {
      this.ejecutar(this.api.rechazarDeposito(s.id, motivo), 'Depósito rechazado.');
    }
  }

  private ejecutar(accion: Observable<void>, aviso: string): void {
    this.error.set(null);
    this.aviso.set(null);
    accion.subscribe({
      next: () => {
        this.aviso.set(aviso);
        this.cargar(this.datos()?.pagina ?? 0);
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
}
