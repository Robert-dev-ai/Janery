/**
 * Comprobantes con el logo de Janery (recibos de pago, retiros, depósitos), para enviar por WhatsApp o guardar (pedido del
 * propietario, 06/12/2026). Se dibujan en el navegador y se entregan como PDF: no pasan por el servidor ni se guardan.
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
  /** Por omisión, un recibo de pago: «Recibo de pago», «Pagó», «Forma de pago» y «Gracias por su pago». */
  titulo?: string;
  etiquetaPersona?: string;
  etiquetaForma?: string;
  pie?: string;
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

export async function dibujarRecibo(d: DatosRecibo, tipo: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> {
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
  ctx.fillText(d.titulo ?? 'Recibo de pago', ANCHO - MARGEN, y + 34);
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
  ctx.fillText(d.etiquetaPersona ?? 'Pagó', MARGEN, y);
  ctx.fillText(d.etiquetaForma ?? 'Forma de pago', ANCHO / 2, y);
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
  ctx.fillText(`Caja Familiar Janery · ${d.pie ?? 'Gracias por su pago'}`, ANCHO / 2, alto - 32);

  return new Promise((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo crear el recibo'))), tipo, 0.92));
}

/**
 * El comprobante como PDF de una página. Es la misma imagen, dentro de un PDF mínimo escrito a mano: así no hace falta
 * una librería de PDF solo para esto. El ancho es el de una hoja A5 (420 puntos) y el alto, el del comprobante.
 */
export async function reciboPdf(d: DatosRecibo): Promise<Blob> {
  const jpeg = await dibujarRecibo(d, 'image/jpeg');
  const datos = new Uint8Array(await jpeg.arrayBuffer());
  const { ancho, alto } = medidasJpeg(datos);
  const anchoPt = 420;
  const altoPt = Math.round((alto / ancho) * anchoPt);
  const contenido = `q ${anchoPt} 0 0 ${altoPt} 0 0 cm /Im0 Do Q`;
  const partes: (string | Uint8Array)[] = [];
  const posiciones: number[] = [];
  let largo = 0;
  // Todo el texto del PDF es ASCII: un carácter es un byte, así las posiciones del índice (xref) son exactas.
  const agregar = (p: string | Uint8Array) => {
    partes.push(p);
    largo += p.length;
  };
  const objeto = (n: number, cuerpo: (string | Uint8Array)[]) => {
    posiciones[n] = largo;
    agregar(`${n} 0 obj\n`);
    cuerpo.forEach(agregar);
    agregar('\nendobj\n');
  };
  agregar('%PDF-1.4\n');
  objeto(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  objeto(2, ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>']);
  objeto(3, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${anchoPt} ${altoPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`]);
  objeto(4, [`<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${datos.length} >>\nstream\n`,
    datos, '\nendstream']);
  objeto(5, [`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`]);
  const xref = largo;
  agregar(`xref\n0 6\n0000000000 65535 f \n${posiciones.slice(1).map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`);
  agregar(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes as BlobPart[], { type: 'application/pdf' });
}

/** Ancho y alto de un JPEG, leídos de su encabezado (marcador SOF). */
function medidasJpeg(b: Uint8Array): { ancho: number; alto: number } {
  let i = 2;
  while (i < b.length) {
    const marcador = b[i + 1];
    const tam = (b[i + 2] << 8) + b[i + 3];
    if (marcador >= 0xc0 && marcador <= 0xc3) {
      return { alto: (b[i + 5] << 8) + b[i + 6], ancho: (b[i + 7] << 8) + b[i + 8] };
    }
    i += 2 + tam;
  }
  throw new Error('No se pudo leer el comprobante');
}

function nombreArchivo(d: DatosRecibo): string {
  const tipo = (d.titulo ?? 'Recibo de pago').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').trim().replace(/ +/g, '-');
  return `${tipo}-janery-${d.codigo ?? d.fecha.getTime()}.pdf`;
}

function descargar(archivo: Blob, nombre: string): void {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

/** Descarga el comprobante en PDF. */
export async function descargarComprobante(d: DatosRecibo): Promise<void> {
  descargar(await reciboPdf(d), nombreArchivo(d));
}

/**
 * Envía el comprobante por WhatsApp. En el celular abre el menú de compartir con el PDF y el mensaje (se elige WhatsApp y
 * el contacto). En la computadora, WhatsApp no deja adjuntar desde un enlace: descarga el PDF y abre el chat de la persona
 * con el mensaje escrito, para arrastrar el PDF al chat.
 */
export async function enviarComprobante(d: DatosRecibo, texto: string, enlaceChat: string | null): Promise<void> {
  const pdf = await reciboPdf(d);
  const archivo = new File([pdf], nombreArchivo(d), { type: 'application/pdf' });
  const celular = matchMedia('(pointer: coarse)').matches;
  if (celular && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') {
        return;
      }
    }
  }
  descargar(pdf, archivo.name);
  if (enlaceChat) {
    window.open(enlaceChat, '_blank', 'noopener');
  }
}
