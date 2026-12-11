import { DatePipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';

import { ApiService, DocumentoCredito } from '../../core/services/api';
import { DialogoService } from '../../shared/components/dialogo';
import { VisorService } from '../../shared/components/visor-servicio';
import { mensajeDeError } from '../../shared/utils/errores';

/**
 * Documentos de una solicitud: varios PDF. Sin al menos uno no se aprueba. Mientras la solicitud espera se suben, se ven y se
 * quitan para reemplazarlos; decidida, quedan solo para verlos (decisión del propietario, 11/12/2026).
 */
@Component({
  selector: 'app-documentos-credito',
  imports: [DatePipe],
  template: `
    <div class="tarjeta mt-4">
      <h3>Documentos de la solicitud</h3>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @for (d of documentos(); track d.id) {
        <p class="flex flex-wrap items-center gap-2">
          <button type="button" class="enlace-boton" (click)="ver(d)">📄 {{ d.nombre }}</button>
          <span class="suave">{{ kb(d.tamano) }} KB · {{ d.creadoEn | date: 'dd/MM/yyyy' : 'America/Guayaquil' }}</span>
          @if (editable()) {
            <button type="button" class="enlace-boton negativo" [attr.aria-label]="'Quitar ' + d.nombre" [disabled]="subiendo()" (click)="quitar(d)">Quitar</button>
          }
        </p>
      } @empty {
        <p class="suave">Aún no ha subido documentos. Sin al menos un PDF su solicitud no se puede aprobar.</p>
      }
      @if (editable()) {
        <label>Agregar documentos en PDF (hasta 10 MB cada uno). Para reemplazar uno, quítelo y suba el correcto.
          <input type="file" accept="application/pdf,.pdf" multiple [disabled]="subiendo()" (change)="subir($event)" />
        </label>
        @if (subiendo()) { <p class="cargando" role="status">Subiendo…</p> }
      }
    </div>
  `,
})
export class DocumentosCredito implements OnInit {
  readonly creditoId = input.required<number>();
  /** Solo mientras la solicitud espera la decisión. */
  readonly editable = input(true);

  private readonly api = inject(ApiService);
  private readonly dialogo = inject(DialogoService);
  private readonly visor = inject(VisorService);

  protected readonly documentos = signal<DocumentoCredito[]>([]);
  protected readonly subiendo = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.api.misDocumentosCredito(this.creditoId()).subscribe({
      next: (d) => this.documentos.set(d),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected kb(bytes: number): number {
    return Math.max(1, Math.round(bytes / 1024));
  }

  protected ver(d: DocumentoCredito): void {
    this.visor.abrir(d.nombre, this.api.miDocumentoCredito(this.creditoId(), d.id), 'pdf');
  }

  protected async quitar(d: DocumentoCredito): Promise<void> {
    if (!(await this.dialogo.confirmar(`¿Quitar «${d.nombre}»? Después puede subir el correcto.`, 'Quitar', true))) {
      return;
    }
    this.error.set(null);
    this.api.quitarMiDocumentoCredito(this.creditoId(), d.id).subscribe({
      next: (lista) => this.documentos.set(lista),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected subir(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const archivos = Array.from(campo.files ?? []);
    if (!archivos.length) {
      return;
    }
    this.subiendo.set(true);
    this.error.set(null);
    this.api.subirDocumentosCredito(this.creditoId(), archivos).subscribe({
      next: (d) => {
        this.documentos.set(d);
        this.subiendo.set(false);
        campo.value = '';
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.subiendo.set(false);
        campo.value = '';
      },
    });
  }
}
