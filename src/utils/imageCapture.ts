import { SCHEMA_LIMITS } from '../types/store';

export type ImageFitMode = 'contain-centered' | 'cover-centered';

export interface AspectFitResult {
  targetWidth: number;
  targetHeight: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
  isCropped: boolean;
}

/**
 * Pure calculation helper to fit any image into the fashion catalog 3:4 aspect ratio
 * with guaranteed horizontal and vertical centering.
 */
export function calculateAspectFitDimensions(
  sourceWidth: number,
  sourceHeight: number,
  targetRatio = 3 / 4,
  mode: ImageFitMode = 'contain-centered',
  maxDimension = 680,
): AspectFitResult {
  const safeSourceW = Math.max(1, sourceWidth);
  const safeSourceH = Math.max(1, sourceHeight);

  // Target 3:4 canvas dimensions bounded by maxDimension (e.g., 510 x 680)
  let targetWidth: number;
  let targetHeight: number;

  if (targetRatio <= 1) {
    targetHeight = maxDimension;
    targetWidth = Math.max(1, Math.round(targetHeight * targetRatio));
  } else {
    targetWidth = maxDimension;
    targetHeight = Math.max(1, Math.round(targetWidth / targetRatio));
  }

  if (mode === 'contain-centered') {
    // Preserve 100% of the garment without clipping edges, centered on neutral studio canvas
    const scale = Math.min(targetWidth / safeSourceW, targetHeight / safeSourceH);
    const drawWidth = Math.max(1, Math.round(safeSourceW * scale));
    const drawHeight = Math.max(1, Math.round(safeSourceH * scale));
    const drawX = Math.round((targetWidth - drawWidth) / 2);
    const drawY = Math.round((targetHeight - drawHeight) / 2);

    return {
      targetWidth,
      targetHeight,
      drawX,
      drawY,
      drawWidth,
      drawHeight,
      isCropped: false,
    };
  }

  // mode === 'cover-centered'
  // Fills canvas, but crops symmetrically from the center rather than from the top
  const scale = Math.max(targetWidth / safeSourceW, targetHeight / safeSourceH);
  const drawWidth = Math.max(1, Math.round(safeSourceW * scale));
  const drawHeight = Math.max(1, Math.round(safeSourceH * scale));
  const drawX = Math.round((targetWidth - drawWidth) / 2);
  const drawY = Math.round((targetHeight - drawHeight) / 2);

  const isCropped = drawWidth > targetWidth || drawHeight > targetHeight;

  return {
    targetWidth,
    targetHeight,
    drawX,
    drawY,
    drawWidth,
    drawHeight,
    isCropped,
  };
}

/**
 * Samples perimeter pixels from a source canvas to blend letterboxed margins
 * seamlessly with the photo's ambient background (studio white, beige sheet, table).
 */
export function sampleCanvasBorderColor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fallback = '#F8F6F2',
): string {
  try {
    const points = [
      [2, 2],
      [width - 3, 2],
      [2, height - 3],
      [width - 3, height - 3],
      [Math.round(width / 2), 2],
      [Math.round(width / 2), height - 3],
    ];

    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;

    for (const [x, y] of points) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const pixel = ctx.getImageData(x, y, 1, 1).data;
        // Ignore fully transparent pixels
        if (pixel[3] > 30) {
          r += pixel[0];
          g += pixel[1];
          b += pixel[2];
          count++;
        }
      }
    }

    if (count === 0) return fallback;
    return `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`;
  } catch {
    return fallback;
  }
}

/**
 * Fits a source image onto a clean 3:4 canvas with centering and size bounds.
 */
export function fitImageToCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  mode: ImageFitMode = 'contain-centered',
  targetRatio = 3 / 4,
  maxDimension = 680,
): HTMLCanvasElement {
  const sw = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
  const sh = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;

  const dims = calculateAspectFitDimensions(sw, sh, targetRatio, mode, maxDimension);

  const canvas = document.createElement('canvas');
  canvas.width = dims.targetWidth;
  canvas.height = dims.targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el procesador de imagen.');
  }

  // If contain mode has margins, fill with sampled edge tone or soft studio neutral
  if (mode === 'contain-centered') {
    // Create a temporary small canvas to sample ambient color
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = sw;
    tempCanvas.height = sh;
    const tempCtx = tempCanvas.getContext('2d');
    let bgColor = '#F8F6F2';
    if (tempCtx) {
      tempCtx.drawImage(source, 0, 0);
      bgColor = sampleCanvasBorderColor(tempCtx, sw, sh, '#F8F6F2');
    }
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, dims.targetWidth, dims.targetHeight);
  }

  ctx.drawImage(source, dims.drawX, dims.drawY, dims.drawWidth, dims.drawHeight);
  return canvas;
}

export function compressCanvasToDataUrl(
  sourceCanvas: HTMLCanvasElement,
  maxDimension = 680,
  initialQuality = 0.74,
): string {
  let workingCanvas = sourceCanvas;

  if (sourceCanvas.width > maxDimension || sourceCanvas.height > maxDimension) {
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
    workingCanvas = outCanvas;
  }

  let quality = initialQuality;
  let dataUrl = workingCanvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > SCHEMA_LIMITS.PRODUCT_IMAGE_STR_MAX && quality > 0.35) {
    quality -= 0.08;
    dataUrl = workingCanvas.toDataURL('image/jpeg', quality);
  }
  return dataUrl;
}

export function captureVideoFrameToDataUrl(
  video: HTMLVideoElement,
  mode: ImageFitMode = 'contain-centered',
): string {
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

  const fittedCanvas = fitImageToCanvas(canvas, mode, 3 / 4, 680);
  return compressCanvasToDataUrl(fittedCanvas, 680, 0.74);
}

export async function compressImageFileToDataUrl(
  file: File,
  mode: ImageFitMode = 'contain-centered',
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no corresponde a una imagen válida.'));
      img.onload = () => {
        try {
          const fittedCanvas = fitImageToCanvas(img, mode, 3 / 4, 680);
          resolve(compressCanvasToDataUrl(fittedCanvas, 680, 0.74));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Rotates an existing base64 image 90 degrees clockwise (e.g. for photos taken sideways).
 */
export async function rotateImageDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('No se pudo cargar la imagen para rotar.'));
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalHeight || img.height;
        canvas.height = img.naturalWidth || img.width;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar canvas para rotación.'));
          return;
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((90 * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);

        // Keep 3:4 framing after rotation
        const refitted = fitImageToCanvas(canvas, 'contain-centered', 3 / 4, 680);
        resolve(compressCanvasToDataUrl(refitted, 680, 0.74));
      } catch (err) {
        reject(err);
      }
    };
    img.src = dataUrl;
  });
}

/**
 * Re-frames an existing base64 product image with a chosen fit mode (e.g. toggle between contain and cover).
 */
export async function reframeImageDataUrl(
  dataUrl: string,
  mode: ImageFitMode,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('No se pudo cargar la imagen para reencuadrar.'));
    img.onload = () => {
      try {
        const fittedCanvas = fitImageToCanvas(img, mode, 3 / 4, 680);
        resolve(compressCanvasToDataUrl(fittedCanvas, 680, 0.74));
      } catch (err) {
        reject(err);
      }
    };
    img.src = dataUrl;
  });
}
