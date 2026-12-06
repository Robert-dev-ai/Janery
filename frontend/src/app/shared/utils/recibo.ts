/**
 * Recibo de un cobro de ventanilla como imagen con el logo de Janery, para compartir por WhatsApp o guardar (pedido del
 * propietario, 06/12/2026). Se dibuja en el navegador: no pasa por el servidor ni guarda nada.
 */
export interface LineaRecibo {
  descripcion: string;
  importe: number;
  /** Desglose en texto, por ejemplo «Letra 17: capital 27.77 · interés 8.33». */
  detalles: string[];
}

export interface DatosRecibo {
  codigo: string | null;
  fecha: Date;
  pagador: string;
  forma: string;
  lineas: LineaRecibo[];
  total: number;
}

const ANCHO = 720;
const MARGEN = 48;
const VERDE = '#15803d';
const TEXTO = '#1b2a25';
const SUAVE = '#5a6a64';
const BORDE = '#c9d5cf';
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function cargarLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolver) => {
    const img = new Image();
    img.onload = () => resolver(img);
    img.onerror = () => resolver(null);
    img.src = 'logo.png';
  });
}

/** Parte un texto en líneas que caben en el ancho dado. */
function partir(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const palabras = texto.split(' ');
  const lineas: string[] = [];
  let actual = '';
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (ctx.measureText(prueba).width > ancho && actual) {
      lineas.push(actual);
      actual = p;
    } else {
      actual = prueba;
    }
  }
  if (actual) {
    lineas.push(actual);
  }
  return lineas;
}

export async function dibujarRecibo(d: DatosRecibo): Promise<Blob> {
  const logo = await cargarLogo();
  const escala = 2;
  const lienzo = document.createElement('canvas');
  const medir = lienzo.getContext('2d')!;
  const fuente = (peso: number, tam: number) => `${peso} ${tam}px Inter, "Segoe UI", Arial, sans-serif`;
  const anchoTexto = ANCHO - MARGEN * 2 - 140;

  // Primero se mide el alto, para que el recibo tenga el tamaño justo.
  medir.font = fuente(600, 20);
  let alto = 300;
  for (const l of d.lineas) {
    alto += partir(medir, l.descripcion, anchoTexto).length * 28 + 10;
    medir.font = fuente(400, 15);
    for (const det of l.detalles) {
      alto += partir(medir, det, anchoTexto).length * 22;
    }
    medir.font = fuente(600, 20);
    alto += 14;
  }
  alto += 150;

  lienzo.width = ANCHO * escala;
  lienzo.height = alto * escala;
  const ctx = lienzo.getContext('2d')!;
  ctx.scale(escala, escala);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ANCHO, alto);
  ctx.fillStyle = VERDE;
  ctx.fillRect(0, 0, ANCHO, 8);

  let y = 40;
  if (logo) {
    const lado = 96;
    ctx.drawImage(logo, MARGEN, y, lado, lado * (logo.height / logo.width));
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = VERDE;
  ctx.font = fuente(700, 28);
  ctx.fillText('Recibo de pago', ANCHO - MARGEN, y + 34);
  ctx.fillStyle = SUAVE;
  ctx.font = fuente(400, 16);
  if (d.codigo) {
    ctx.fillText(`N.º ${d.codigo}`, ANCHO - MARGEN, y + 62);
  }
  ctx.fillText(d.fecha.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' }),
    ANCHO - MARGEN, y + 86);

  y = 170;
  ctx.textAlign = 'left';
  ctx.fillStyle = SUAVE;
  ctx.font = fuente(400, 15);
  ctx.fillText('Pagó', MARGEN, y);
  ctx.fillText('Forma de pago', ANCHO / 2, y);
  ctx.fillStyle = TEXTO;
  ctx.font = fuente(600, 18);
  ctx.fillText(d.pagador, MARGEN, y + 24);
  ctx.fillText(d.forma, ANCHO / 2, y + 24);

  y += 52;
  ctx.strokeStyle = BORDE;
  ctx.beginPath();
  ctx.moveTo(MARGEN, y);
  ctx.lineTo(ANCHO - MARGEN, y);
  ctx.stroke();
  y += 34;

  for (const l of d.lineas) {
    ctx.font = fuente(600, 20);
    ctx.fillStyle = TEXTO;
    const titulo = partir(ctx, l.descripcion, anchoTexto);
    titulo.forEach((t, i) => ctx.fillText(t, MARGEN, y + i * 28));
    ctx.textAlign = 'right';
    ctx.fillText(USD.format(l.importe), ANCHO - MARGEN, y);
    ctx.textAlign = 'left';
    y += titulo.length * 28;
    ctx.font = fuente(400, 15);
    ctx.fillStyle = SUAVE;
    for (const det of l.detalles) {
      for (const t of partir(ctx, det, anchoTexto)) {
        ctx.fillText(t, MARGEN, y);
        y += 22;
      }
    }
    y += 24;
  }

  ctx.strokeStyle = BORDE;
  ctx.beginPath();
  ctx.moveTo(MARGEN, y - 10);
  ctx.lineTo(ANCHO - MARGEN, y - 10);
  ctx.stroke();
  y += 26;
  ctx.font = fuente(700, 24);
  ctx.fillStyle = TEXTO;
  ctx.fillText('Total', MARGEN, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = VERDE;
  ctx.fillText(USD.format(d.total), ANCHO - MARGEN, y);

  ctx.textAlign = 'center';
  ctx.fillStyle = SUAVE;
  ctx.font = fuente(400, 14);
  ctx.fillText('Caja Familiar Janery · Gracias por su pago', ANCHO / 2, alto - 32);

  return new Promise((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo crear el recibo'))), 'image/png'));
}

/** En el celular abre el menú de compartir (WhatsApp, correo…); si no se puede, descarga la imagen. */
export async function compartirRecibo(d: DatosRecibo): Promise<void> {
  const imagen = await dibujarRecibo(d);
  const nombre = `recibo-janery-${d.codigo ?? d.fecha.getTime()}.png`;
  const archivo = new File([imagen], nombre, { type: 'image/png' });
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: 'Recibo de pago · Janery' });
      return;
    } catch (e) {
      // Si la persona cerró el menú de compartir, no se descarga nada.
      if ((e as DOMException).name === 'AbortError') {
        return;
      }
    }
  }
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(imagen);
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}
