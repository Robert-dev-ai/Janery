import { Component, computed, ElementRef, inject, Injectable, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Megaphone, Pencil } from 'lucide-angular';

import { AuthService } from '../core/auth/auth';
import { Anuncio, ApiService, LetraAnuncio } from '../core/services/api';
import { alCambiar } from '../core/services/tiempo-real';
import { mensajeDeError } from '../shared/utils/errores';

/** Las mismas que acepta el backend (AppController). Su aspecto está en styles.css. */
const LETRAS: { valor: LetraAnuncio; nombre: string }[] = [
  { valor: 'NORMAL', nombre: 'Normal' },
  { valor: 'CLASICA', nombre: 'Clásica' },
  { valor: 'MANUSCRITA', nombre: 'Manuscrita' },
  { valor: 'MAQUINA', nombre: 'Máquina' },
  { valor: 'IMPACTO', nombre: 'Impacto' },
];

/**
 * El último aviso recibido; null si todavía no se sabe. Vive fuera de la franja porque cada panel crea la suya: sin esto, al
 * pasar de un panel al otro el aviso desaparecía y se veía el botón de publicar hasta que respondía el servidor.
 */
@Injectable({ providedIn: 'root' })
export class UltimoAnuncio {
  readonly valor = signal<Anuncio | null>(null);
}

/**
 * Aviso de la presidencia que corre de derecha a izquierda en una franja arriba de todo, a lo ancho de la pantalla (pedido
 * del propietario, 01/01/2027: dentro de la cabecera quedaba muy corto en el celular). Se actualiza en vivo al publicarse.
 * Quien puede publicar lo cambia o lo quita desde aquí mismo y elige su letra. Sin aviso, la franja no se muestra y el botón
 * para publicarlo está en la cabecera (LayoutPanel).
 */
@Component({
  selector: 'app-anuncio-cabecera',
  imports: [FormsModule, LucideAngularModule],
  host: { class: 'anuncio-contenedor' },
  template: `
    @if (texto(); as t) {
      <div class="anuncio" role="marquee" [attr.aria-label]="'Aviso: ' + t">
        <span class="anuncio-etiqueta"><lucide-icon [img]="iconos.Megaphone" [size]="14" aria-hidden="true" /><span>Aviso</span></span>
        <div class="anuncio-pista">
          <span [class]="'anuncio-texto ' + clase(letra())" [style.--duracion]="duracion(t)">{{ t }}</span>
        </div>
        @if (puedePublicar) {
          <button type="button" class="anuncio-editar" title="Cambiar el aviso" aria-label="Cambiar el aviso" (click)="editar()">
            <lucide-icon [img]="iconos.Pencil" [size]="14" aria-hidden="true" />
          </button>
        }
      </div>
    }
    @if (puedePublicar) {
      <dialog #dialogo class="dialogo" aria-label="Aviso para todos">
        <form (ngSubmit)="publicar(textoNuevo)">
          <label for="anuncio-nuevo">Aviso para todos (hasta 300 letras)</label>
          <textarea id="anuncio-nuevo" name="texto" rows="3" maxlength="300" [class]="'mb-4 ' + clase(letraNueva)" [(ngModel)]="textoNuevo"></textarea>
          <fieldset class="letras">
            <legend>Tipo de letra</legend>
            @for (l of letras; track l.valor) {
              <label [class]="clase(l.valor)">
                <input type="radio" name="letra" [value]="l.valor" [(ngModel)]="letraNueva" /> {{ l.nombre }}
              </label>
            }
          </fieldset>
          @if (error(); as e) { <p class="error" role="alert">{{ e }}</p> }
          <div class="dialogo-acciones flex-wrap">
            @if (texto()) {
              <button type="button" class="peligro mr-auto" [disabled]="guardando()" (click)="publicar('')">Quitar aviso</button>
            }
            <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
            <button type="submit" [disabled]="guardando() || !textoNuevo.trim()">Publicar</button>
          </div>
        </form>
      </dialog>
    }
  `,
})
export class AnuncioCabecera implements OnInit {
  private readonly api = inject(ApiService);
  private readonly ultimo = inject(UltimoAnuncio).valor;
  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly iconos = { Megaphone, Pencil };
  protected readonly letras = LETRAS;
  readonly puedePublicar = inject(AuthService).tienePermiso('PUBLICAR_ANUNCIOS');
  readonly texto = computed(() => this.ultimo()?.texto ?? null);
  /** Ya se sabe que no hay aviso: mientras se espera la respuesta no se ofrece publicar uno. */
  readonly sinAviso = computed(() => this.ultimo() !== null && !this.texto());
  protected readonly letra = computed<LetraAnuncio>(() => this.ultimo()?.letra ?? 'NORMAL');
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected textoNuevo = '';
  protected letraNueva: LetraAnuncio = 'NORMAL';

  constructor() {
    alCambiar(() => this.ngOnInit(), ['ANUNCIO']);
  }

  ngOnInit(): void {
    this.api.anuncio().subscribe({
      next: (a) => this.ultimo.set(a),
      // Si falla, queda el que ya se veía.
      error: () => this.ultimo.update((a) => a ?? { texto: null, fecha: null, letra: null }),
    });
  }

  /** Velocidad pareja: un aviso largo tarda más en cruzar, no corre más rápido. */
  protected duracion(texto: string): string {
    return `${Math.max(12, Math.round(texto.length * 0.22))}s`;
  }

  protected clase(letra: LetraAnuncio): string {
    return `letra-${letra.toLowerCase()}`;
  }

  /** Abre el formulario con el aviso y la letra actuales. */
  editar(): void {
    this.textoNuevo = this.texto() ?? '';
    this.letraNueva = this.letra();
    this.error.set(null);
    this.dialogo()?.nativeElement.showModal();
  }

  /** Un texto vacío quita el aviso. */
  protected publicar(texto: string): void {
    this.guardando.set(true);
    this.error.set(null);
    this.api.publicarAnuncio(texto.trim(), this.letraNueva).subscribe({
      next: (a) => {
        this.guardando.set(false);
        this.ultimo.set(a);
        this.dialogo()?.nativeElement.close();
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
