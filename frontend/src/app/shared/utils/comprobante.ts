const MAX_BYTES = 10 * 1024 * 1024;
/** Lo que el servidor guarda tal cual. */
const ADMITIDAS = ['image/jpeg', 'image/png', 'image/webp'];
/** Suficiente para leer cualquier comprobante. */
const LADO_MAXIMO = 2400;

/**
 * Deja el archivo como lo admite el servidor: un PDF o una foto JPG, PNG o WEBP de hasta 10 MB. Una foto en otro formato
 * (como HEIC, la del iPhone) o demasiado pesada se pasa a JPG. Si no se puede, lanza un Error con el motivo para la persona.
 */
export async function prepararComprobante(archivo: File): Promise<File> {
  if (archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)) {
    if (archivo.size > MAX_BYTES) {
      throw new Error('Ese PDF pesa más de 10 MB. Envíe una foto o un PDF más liviano.');
    }
    return archivo;
  }
  if (!archivo.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(archivo.name)) {
    throw new Error('El comprobante debe ser una foto o un PDF.');
  }
  if (ADMITIDAS.includes(archivo.type) && archivo.size <= MAX_BYTES) {
    return archivo;
  }
  try {
    return await aJpg(archivo);
  } catch {
    throw new Error('No se pudo leer esa foto. Tómela de nuevo o envíe una captura de pantalla.');
  }
}

async function aJpg(archivo: File): Promise<File> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const pincel = lienzo.getContext('2d')!;
  // Un fondo transparente saldría negro en JPG.
  pincel.fillStyle = '#fff';
  pincel.fillRect(0, 0, lienzo.width, lienzo.height);
  pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  const datos = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, 'image/jpeg', 0.85));
  if (!datos) {
    throw new Error('sin imagen');
  }
  return new File([datos], archivo.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' });
}
