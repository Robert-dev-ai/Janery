import { Component, DestroyRef, ElementRef, inject, Injectable, NgZone, OnInit, viewChild } from '@angular/core';
import { LucideAngularModule, Snowflake } from 'lucide-angular';

/**
 * Nieve de Navidad (pedido del propietario, 11/12/2026): copos que caen sobre el panel y un copo junto a las notificaciones
 * que, al pulsarlo, hace caer muchos más. Solo del 1 de diciembre al 6 de enero, para que no haya que quitarla a mano.
 */
export function esTemporadaNavidad(hoy = new Date()): boolean {
  const mes = hoy.getMonth();
  return mes === 11 || (mes === 0 && hoy.getDate() <= 6);
}

/** Quien pidió al sistema menos animaciones no ve caer la nieve. */
function animacionesReducidas(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

@Injectable({ providedIn: 'root' })
export class NieveService {
  readonly activa = esTemporadaNavidad() && !animacionesReducidas();
  private oyente: ((cantidad: number) => void) | null = null;

  registrar(oyente: (cantidad: number) => void): void {
    this.oyente = oyente;
  }

  /** Una ráfaga de copos grandes que caen una sola vez. */
  rafaga(cantidad = 70): void {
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
  /** Los de la ráfaga son copos dibujados y no vuelven a caer. */
  rafaga: boolean;
  giro: number;
}

const COPOS_DE_FONDO = 36;
const MAXIMO = 260;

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
    for (let i = 0; i < COPOS_DE_FONDO; i++) {
      this.copos.push(this.nuevo(false, Math.random() * this.alto));
    }
    this.servicio.registrar((cantidad) => {
      for (let i = 0; i < cantidad && this.copos.length < MAXIMO; i++) {
        this.copos.push(this.nuevo(true, -20 - Math.random() * this.alto * 0.6));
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
      radio: rafaga ? 7 + Math.random() * 9 : 1.2 + Math.random() * 2.3,
      velocidad: rafaga ? 1.2 + Math.random() * 1.6 : 0.35 + Math.random() * 0.75,
      vaiven: 0.3 + Math.random() * 0.9,
      fase: Math.random() * Math.PI * 2,
      rafaga,
      giro: Math.random() * Math.PI,
    };
  }

  private dibujar(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.clearRect(0, 0, this.ancho, this.alto);
    // Blanco con una sombra azulada, para que se vea también sobre el fondo claro.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.shadowColor = 'rgba(70, 110, 140, 0.45)';
    ctx.shadowBlur = 3;
    const quedan: Copo[] = [];
    for (const c of this.copos) {
      c.fase += 0.02 * dt;
      c.y += c.velocidad * dt;
      c.x += Math.sin(c.fase) * c.vaiven * 0.5 * dt;
      if (c.rafaga) {
        c.giro += 0.01 * dt;
        this.cristal(ctx, c);
      } else {
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radio, 0, Math.PI * 2);
        ctx.fill();
      }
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

  /** Un copo de seis brazos con sus ramitas. */
  private cristal(ctx: CanvasRenderingContext2D, c: Copo): void {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.giro);
    ctx.lineWidth = Math.max(1, c.radio / 7);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -c.radio);
      ctx.moveTo(0, -c.radio * 0.55);
      ctx.lineTo(-c.radio * 0.28, -c.radio * 0.8);
      ctx.moveTo(0, -c.radio * 0.55);
      ctx.lineTo(c.radio * 0.28, -c.radio * 0.8);
      ctx.rotate(Math.PI / 3);
    }
    ctx.stroke();
    ctx.restore();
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
