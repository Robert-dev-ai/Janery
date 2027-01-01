import { Component, DestroyRef, ElementRef, inject, Injectable, NgZone, OnInit, viewChild } from '@angular/core';
import { LucideAngularModule, PartyPopper } from 'lucide-angular';

/**
 * Año Nuevo (pedido del propietario, 01/01/2027; reemplaza a la nieve de Navidad): confeti que cae sobre el panel y un botón
 * junto a las notificaciones que lanza un fuego artificial. Solo del 26 de diciembre al 15 de enero, para que no haya que
 * quitarlo a mano.
 */
export function esTemporadaAnoNuevo(hoy = new Date()): boolean {
  const mes = hoy.getMonth();
  return (mes === 11 && hoy.getDate() >= 26) || (mes === 0 && hoy.getDate() <= 15);
}

/** El año que se celebra: en diciembre, el que viene. */
export function anoQueEmpieza(hoy = new Date()): number {
  return hoy.getFullYear() + (hoy.getMonth() === 11 ? 1 : 0);
}

/** Quien pidió al sistema menos animaciones no ve el confeti ni los fuegos. */
function animacionesReducidas(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Dorado, verde de Janery, plata y cobre: se ven sobre el fondo claro y sobre el oscuro. */
const COLORES = ['#d4a017', '#1f9a4f', '#9aa8b5', '#e9b949', '#c8553d'];
const CONFETI = 14;
const CHISPAS_POR_FUEGO = 28;
/** Aunque se pulse muchas veces seguidas, nunca hay más a la vez: demasiadas figuras ponen lentos los teléfonos. */
export const MAXIMO_FUEGOS = 3;
/** Lo que dura un fuego, en cuadros de 1/60 s. */
const DURACION = 75;

export function puedeLanzar(encendidos: number): boolean {
  return encendidos < MAXIMO_FUEGOS;
}

@Injectable({ providedIn: 'root' })
export class AnoNuevoService {
  readonly activo = esTemporadaAnoNuevo() && !animacionesReducidas();
  private oyente: (() => void) | null = null;

  registrar(oyente: (() => void) | null): void {
    this.oyente = oyente;
  }

  lanzarFuego(): void {
    this.oyente?.();
  }
}

interface Papel {
  x: number;
  y: number;
  lado: number;
  velocidad: number;
  fase: number;
  giro: number;
  color: string;
}

interface Fuego {
  x: number;
  y: number;
  edad: number;
  color: string;
  chispas: { dx: number; dy: number }[];
}

/** El confeti y los fuegos: un lienzo encima del panel que deja pasar los clics. Sin sombras ni halos, que son lentos. */
@Component({
  selector: 'app-fiesta',
  template: `<canvas #lienzo aria-hidden="true"></canvas>`,
  styles: `
    :host { position: fixed; inset: 0; z-index: 25; pointer-events: none; }
    canvas { width: 100%; height: 100%; display: block; }
  `,
})
export class Fiesta implements OnInit {
  private readonly servicio = inject(AnoNuevoService);
  private readonly zona = inject(NgZone);
  private readonly destruir = inject(DestroyRef);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');

  private papeles: Papel[] = [];
  private fuegos: Fuego[] = [];
  private ancho = 0;
  private alto = 0;
  private cuadro = 0;
  private anterior = 0;

  ngOnInit(): void {
    if (!this.servicio.activo) {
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
    this.papeles = Array.from({ length: CONFETI }, (_, i) => this.papel(i));
    this.servicio.registrar(() => {
      if (puedeLanzar(this.fuegos.length)) {
        this.fuegos.push(this.fuego());
      }
    });

    // Fuera de Angular: dibujar cada cuadro no debe revisar las pantallas.
    this.zona.runOutsideAngular(() => {
      const paso = (t: number) => {
        const dt = Math.min((t - (this.anterior || t)) / 16.7, 3);
        this.anterior = t;
        ctx.clearRect(0, 0, this.ancho, this.alto);
        this.dibujarConfeti(ctx, dt);
        this.dibujarFuegos(ctx, dt);
        this.cuadro = requestAnimationFrame(paso);
      };
      this.cuadro = requestAnimationFrame(paso);
      window.addEventListener('resize', medir);
      this.destruir.onDestroy(() => {
        cancelAnimationFrame(this.cuadro);
        window.removeEventListener('resize', medir);
        this.servicio.registrar(null);
      });
    });
  }

  private papel(i: number): Papel {
    return {
      x: Math.random() * this.ancho,
      y: Math.random() * this.alto,
      lado: 6 + Math.random() * 4,
      velocidad: 0.5 + Math.random() * 0.7,
      fase: Math.random() * Math.PI * 2,
      giro: Math.random() * Math.PI,
      color: COLORES[i % COLORES.length],
    };
  }

  /** Estalla en la mitad de arriba, lejos de los bordes y, en computadora, del menú lateral, que lo taparía. */
  private fuego(): Fuego {
    const desde = this.ancho >= 1024 ? 0.38 : 0.2;
    const fuerza = Math.min(this.ancho, this.alto) / 190;
    return {
      x: this.ancho * (desde + Math.random() * (0.84 - desde)),
      y: this.alto * (0.2 + Math.random() * 0.25),
      edad: 0,
      color: COLORES[Math.floor(Math.random() * COLORES.length)],
      chispas: Array.from({ length: CHISPAS_POR_FUEGO }, (_, i) => {
        const angulo = (i / CHISPAS_POR_FUEGO) * Math.PI * 2;
        // Dos anillos: uno grande y otro a la mitad.
        const v = fuerza * (i % 2 ? 1 : 0.55) * (0.9 + Math.random() * 0.2);
        return { dx: Math.cos(angulo) * v, dy: Math.sin(angulo) * v };
      }),
    };
  }

  private dibujarConfeti(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.globalAlpha = 0.65;
    for (const p of this.papeles) {
      p.fase += 0.04 * dt;
      p.giro += 0.015 * dt;
      p.y += p.velocidad * dt;
      p.x += Math.sin(p.fase * 0.5) * 0.4 * dt;
      if (p.y - p.lado > this.alto) {
        p.y = -p.lado;
        p.x = Math.random() * this.ancho;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.giro);
      // Se angosta y se ensancha, como un papel que da vueltas al caer.
      ctx.scale(Math.cos(p.fase), 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.lado / 2, -p.lado * 0.8, p.lado, p.lado * 1.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private dibujarFuegos(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.5;
    for (const f of this.fuegos) {
      f.edad += dt;
      const avance = Math.min(f.edad / DURACION, 1);
      // Salen rápido y se frenan; la cola es donde estaban un poco antes.
      const lejos = (a: number) => DURACION * 0.5 * (1 - (1 - a) ** 3);
      const punta = lejos(avance);
      const cola = lejos(Math.max(0, avance - 0.12));
      const caida = 40 * avance * avance;
      ctx.globalAlpha = 1 - avance * avance;
      ctx.strokeStyle = f.color;
      ctx.beginPath();
      for (const c of f.chispas) {
        ctx.moveTo(f.x + c.dx * cola, f.y + c.dy * cola + caida);
        ctx.lineTo(f.x + c.dx * punta, f.y + c.dy * punta + caida);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.fuegos = this.fuegos.filter((f) => f.edad < DURACION);
  }
}

/** El botón junto a las notificaciones: cada toque lanza un fuego artificial. */
@Component({
  selector: 'app-boton-fuegos',
  imports: [LucideAngularModule],
  template: `
    @if (servicio.activo) {
      <button type="button" class="icono-boton fuegos" [title]="'¡Feliz Año Nuevo ' + ano + '! Pulse para lanzar fuegos artificiales'"
        aria-label="Lanzar fuegos artificiales" (click)="servicio.lanzarFuego()">
        <lucide-icon [img]="icono" [size]="20" aria-hidden="true" />
      </button>
    }
  `,
  styles: `
    .fuegos { color: #c08a0c; }
    .fuegos lucide-icon { display: inline-flex; animation: fuegos-saludo 4s ease-in-out infinite; }
    .fuegos:active lucide-icon { transform: scale(0.85); animation: none; }
    @keyframes fuegos-saludo { 0%, 80%, 100% { transform: rotate(0); } 85%, 95% { transform: rotate(-14deg); } 90% { transform: rotate(12deg); } }
  `,
})
export class BotonFuegos {
  protected readonly servicio = inject(AnoNuevoService);
  protected readonly icono = PartyPopper;
  protected readonly ano = anoQueEmpieza();
}
