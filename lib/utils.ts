import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPrice(amount: number) {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateString: string | null) {
  if (!dateString) return 'No definida';
  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateString));
}

export function formatDistritoProvincia(
  distrito?: string | null,
  provincia?: string | null
) {
  const nombreDistrito = String(distrito || '').trim();
  if (!nombreDistrito) return null;

  const nombreProvincia = String(provincia || '').trim();
  return nombreProvincia ? `${nombreDistrito} (${nombreProvincia})` : nombreDistrito;
}

export function getPlanBeneficiosExtras(plan: { caracteristicas?: unknown }): string[] {
  return Array.isArray(plan.caracteristicas)
    ? plan.caracteristicas.filter(
        (item): item is string =>
          typeof item === 'string' &&
          item.trim().length > 0 &&
          !/^hasta\s+\d+\s+fotos?$/i.test(item.trim())
      )
    : [];
}

export function getPlanBeneficios(plan: { limite_fotos: number; caracteristicas?: unknown }): string[] {
  return [`Hasta ${plan.limite_fotos} fotos`, ...getPlanBeneficiosExtras(plan)];
}

/**
 * Convierte una imagen a WebP conservando su resolución original (hasta 4096 px
 * de lado para evitar límites de canvas en móviles). La calidad 0.92 mantiene
 * el aspecto visual de la foto original y reduce bastante el peso del archivo.
 */
export async function convertImageToWebP(
  file: File,
  quality = 0.92,
  maxDimension = 4096
): Promise<File> {
  const image = await loadImageSource(file);

  try {
    let width = image.width;
    let height = image.height;
    const longestSide = Math.max(width, height);

    if (maxDimension > 0 && longestSide > maxDimension) {
      const scale = maxDimension / longestSide;
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el canvas.');
    }

    ctx.drawImage(image.source, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/webp', quality);
    });

    if (!blob) {
      throw new Error('El navegador no pudo convertir la imagen a WebP.');
    }

    const cleanName = file.name.replace(/\.[^.]+$/, '') || 'imagen';
    return new File([blob], `${cleanName}.webp`, {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } finally {
    image.dispose();
  }
}

type LoadedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose: () => void;
};

async function loadImageSource(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close(),
      };
    } catch {
      // Algunos navegadores no decodifican ciertos formatos con createImageBitmap.
      // En ese caso se intenta con un <img> tradicional.
    }
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      image.src = objectUrl;
    });

    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      dispose: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}
