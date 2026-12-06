import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { SolicitudesDeposito } from './solicitudes-deposito';
import { SolicitudesRetiro } from './solicitudes-retiro';

/**
 * Lo que las personas piden desde su cuenta y espera al personal: depósitos y pagos por confirmar, y retiros por entregar.
 * Decisión del propietario (06/12/2026): eran dos páginas del menú con poco contenido; ahora una, con dos pestañas.
 */
@Component({
  selector: 'app-solicitudes',
  imports: [RouterLink, SolicitudesDeposito, SolicitudesRetiro],
  template: `
    <h1>Solicitudes</h1>
    <div class="acciones mb-2" role="tablist" aria-label="Tipo de solicitud">
      <a role="tab" [class.boton]="tipo() === 'depositos'" [class.boton-claro]="tipo() !== 'depositos'" [attr.aria-selected]="tipo() === 'depositos'" routerLink="/admin/solicitudes/depositos">Depósitos y pagos</a>
      <a role="tab" [class.boton]="tipo() === 'retiros'" [class.boton-claro]="tipo() !== 'retiros'" [attr.aria-selected]="tipo() === 'retiros'" routerLink="/admin/solicitudes/retiros">Retiros de dinero</a>
    </div>
    @if (tipo() === 'retiros') {
      <app-solicitudes-retiro [incrustado]="true" />
    } @else {
      <app-solicitudes-deposito [incrustado]="true" />
    }
  `,
})
export class Solicitudes {
  private readonly parametros = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('tipo'))));
  protected readonly tipo = computed(() => (this.parametros() === 'retiros' ? 'retiros' : 'depositos'));
}
