import { Component, DestroyRef, ElementRef, inject, Injectable, NgZone, OnInit, viewChild } from '@angular/core';
import { LucideAngularModule, Snowflake } from 'lucide-angular';

/**
 * Nieve de Navidad (pedido del propietario, 11/12/2026): copos que caen sobre el panel y un copo junto a las notificaciones
 * que, al pulsarlo, hace caer unos pocos más (26/12/2026: antes eran 35 por toque y los teléfonos se ponían lentos). Solo del 1 de diciembre al 6 de enero, para que no haya que quitarla a mano.
 */
export function esTemporadaNavidad(hoy = new Date()): boolean {
  const mes = hoy.getMonth();
  return mes === 11 || (mes === 0 && hoy.getDate() <= 6);
}

/** Quien pidió al sistema menos animaciones no ve caer la nieve. */
function animacionesReducidas(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const COPOS_DE_FONDO = 12;
export const COPOS_POR_TOQUE = 3;
/** Aunque se pulse muchas veces seguidas, nunca hay más de estos adicionales a la vez. */
const MAXIMO_ADICIONALES = 9;
/** Tamaño del copo ya dibujado que se copia en cada cuadro: cabe el más grande (16) en pantallas de doble densidad. */
const LADO_SELLO = 72;

/** Cuántos de los pedidos se agregan sin pasar del máximo. */
export function coposPermitidos(adicionales: number, pedidos: number): number {
  return Math.max(0, Math.min(pedidos, MAXIMO_ADICIONALES - adicionales));
}

@Injectable({ providedIn: 'root' })
export class NieveService {
  readonly activa = esTemporadaNavidad() && !animacionesReducidas();
  private oyente: ((cantidad: number) => void) | null = null;

  registrar(oyente: (cantidad: number) => void): void {
    this.oyente = oyente;
  }

  /** Unos copos grandes que caen una sola vez. */
  rafaga(cantidad = COPOS_POR_TOQUE): void {
    this.oyente?.(cantidad);
  }
}

interface Copo {
  x: number;
  y: number;
  radio: number;
  velocidad: number;
  vaiven: number;
  fase: number;
  /** Los de la ráfaga son más grandes y no vuelven a caer. */
  rafaga: boolean;
  giro: number;
}


/** La nieve que cae: un lienzo encima del panel que deja pasar los clics. */
@Component({
  selector: 'app-nieve',
  template: `<canvas #lienzo aria-hidden="true"></canvas>`,
  styles: `
    :host { position: fixed; inset: 0; z-index: 25; pointer-events: none; }
    canvas { width: 100%; height: 100%; display: block; }
  `,
})
export class Nieve implements OnInit {
  private readonly servicio = inject(NieveService);
  private readonly zona = inject(NgZone);
  private readonly destruir = inject(DestroyRef);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');

  private copos: Copo[] = [];
  private sello: HTMLCanvasElement | null = null;
  private ancho = 0;
  private alto = 0;
  private cuadro = 0;
  private anterior = 0;

  ngOnInit(): void {
    if (!this.servicio.activa) {
      return;
    }
    const lienzo = this.lienzo().nativeElement;
    const ctx = lienzo.getContext('2d');
    if (!ctx) {
      return;
    }
    const medir = () => {
      const escala = Math.min(window.devicePixelRatio || 1, 2);
      this.ancho = window.innerWidth;
      this.alto = window.innerHeight;
      lienzo.width = this.ancho * escala;
      lienzo.height = this.alto * escala;
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
    };
    medir();
    this.sello = this.dibujarSello();
    for (let i = 0; i < COPOS_DE_FONDO; i++) {
      this.copos.push(this.nuevo(false, Math.random() * this.alto));
    }
    this.servicio.registrar((cantidad) => {
      const permitidos = coposPermitidos(this.copos.filter((c) => c.rafaga).length, cantidad);
      for (let i = 0; i < permitidos; i++) {
        this.copos.push(this.nuevo(true, -20 - Math.random() * this.alto * 0.2));
      }
    });

    // Fuera de Angular: dibujar cada cuadro no debe revisar las pantallas.
    this.zona.runOutsideAngular(() => {
      const paso = (t: number) => {
        const dt = Math.min((t - (this.anterior || t)) / 16.7, 3);
        this.anterior = t;
        this.dibujar(ctx, dt);
        this.cuadro = requestAnimationFrame(paso);
      };
      this.cuadro = requestAnimationFrame(paso);
      window.addEventListener('resize', medir);
      this.destruir.onDestroy(() => {
        cancelAnimationFrame(this.cuadro);
        window.removeEventListener('resize', medir);
        this.servicio.registrar(() => undefined);
      });
    });
  }

  private nuevo(rafaga: boolean, y: number): Copo {
    return {
      x: Math.random() * this.ancho,
      y,
      radio: rafaga ? 7 + Math.random() * 9 : 5 + Math.random() * 5,
      velocidad: rafaga ? 1.2 + Math.random() * 1.6 : 0.4 + Math.random() * 0.6,
      vaiven: 0.3 + Math.random() * 0.9,
      fase: Math.random() * Math.PI * 2,
      rafaga,
      giro: Math.random() * Math.PI,
    };
  }

  private dibujar(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.clearRect(0, 0, this.ancho, this.alto);
    const quedan: Copo[] = [];
    for (const c of this.copos) {
      c.fase += 0.02 * dt;
      c.y += c.velocidad * dt;
      c.x += Math.sin(c.fase) * c.vaiven * 0.5 * dt;
      c.giro += 0.01 * dt;
      this.cristal(ctx, c);
      if (c.y - c.radio > this.alto) {
        if (c.rafaga) {
          continue;
        }
        c.y = -c.radio;
        c.x = Math.random() * this.ancho;
      }
      quedan.push(c);
    }
    this.copos = quedan;
  }

  private cristal(ctx: CanvasRenderingContext2D, c: Copo): void {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.giro);
    // El sello deja un margen alrededor del copo para su halo.
    const medio = c.radio * 1.25;
    ctx.drawImage(this.sello!, -medio, -medio, medio * 2, medio * 2);
    ctx.restore();
  }

  /**
   * Un copo de seis brazos con sus ramitas, algo transparente y azul (11/12/2026), del color del copo de la cabecera, para
   * que se vea sobre el fondo claro sin tapar lo que hay debajo. Se dibuja una sola vez: el halo es lo más lento y
   * calcularlo en cada cuadro para cada copo trababa los teléfonos.
   */
  private dibujarSello(): HTMLCanvasElement {
    const sello = document.createElement('canvas');
    sello.width = sello.height = LADO_SELLO;
    const ctx = sello.getContext('2d')!;
    const radio = LADO_SELLO / 2 / 1.25;
    ctx.translate(LADO_SELLO / 2, LADO_SELLO / 2);
    ctx.strokeStyle = 'rgba(91, 155, 213, 0.6)';
    ctx.shadowColor = 'rgba(255, 255, 255, 0.5)';
    ctx.shadowBlur = 6;
    ctx.lineWidth = radio / 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radio);
      ctx.moveTo(0, -radio * 0.55);
      ctx.lineTo(-radio * 0.28, -radio * 0.8);
      ctx.moveTo(0, -radio * 0.55);
      ctx.lineTo(radio * 0.28, -radio * 0.8);
      ctx.rotate(Math.PI / 3);
    }
    ctx.stroke();
    return sello;
  }
}

/** El copo junto a las notificaciones: al pulsarlo cae más nieve. */
@Component({
  selector: 'app-copo-navidad',
  imports: [LucideAngularModule],
  template: `
    @if (servicio.activa) {
      <button type="button" class="icono-boton copo-navidad" title="¡Feliz Navidad! Pulse para que nieve más"
        aria-label="Hacer caer más nieve" (click)="nevar()">
        <lucide-icon [img]="icono" [size]="20" aria-hidden="true" />
      </button>
    }
  `,
  styles: `
    .copo-navidad { color: #5b9bd5; }
    .copo-navidad lucide-icon { display: inline-flex; animation: copo-girar 6s linear infinite; }
    .copo-navidad:active lucide-icon { animation-duration: 0.6s; }
    @keyframes copo-girar { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .copo-navidad lucide-icon { animation: none; } }
  `,
})
export class CopoNavidad {
  protected readonly servicio = inject(NieveService);
  protected readonly icono = Snowflake;

  protected nevar(): void {
    this.servicio.rafaga();
  }
}
