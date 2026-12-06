import { SCHEMA_LIMITS } from '../types/store';

export function compressCanvasToDataUrl(
  sourceCanvas: HTMLCanvasElement,
  maxDimension = 680,
  initialQuality = 0.74,
): string {
  const scale = Math.min(1, maxDimension / Math.max(sourceCanvas.width, sourceCanvas.height));
  const targetW = Math.max(1, Math.round(sourceCanvas.width * scale));
  const targetH = Math.max(1, Math.round(sourceCanvas.height * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el procesador de imagen.');
  }
  ctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);

  let quality = initialQuality;
  let dataUrl = outCanvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > SCHEMA_LIMITS.PRODUCT_IMAGE_STR_MAX && quality > 0.35) {
    quality -= 0.1;
    dataUrl = outCanvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

export function captureVideoFrameToDataUrl(video: HTMLVideoElement): string {
  const width = video.videoWidth || 640;
  const height = video.videoHeight || 480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo capturar la imagen desde la cámara.');
  }
  ctx.drawImage(video, 0, 0, width, height);
  return compressCanvasToDataUrl(canvas, 680, 0.74);
}

export async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no corresponde a una imagen válida.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0);
        try {
          resolve(compressCanvasToDataUrl(canvas, 680, 0.74));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
