export const MOBILE_BANNER_TARGET_RATIO = 2048 / 902; // 2.2705:1
export const MOBILE_BANNER_MIN_RATIO = 2.05;
export const MOBILE_BANNER_MAX_RATIO = 2.5;

const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
]);

export interface ImageDimensionInfo {
  width: number;
  height: number;
  ratio: number;
}

export async function inspectImageFileDimensions(file: File): Promise<ImageDimensionInfo | null> {
  if (typeof window === 'undefined' || file.type === 'image/svg+xml') {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<ImageDimensionInfo | null>((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        if (!w || !h) {
          resolve(null);
          return;
        }
        resolve({ width: w, height: h, ratio: w / h });
      };
      img.onerror = () => resolve(null);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function inspectImageUrlDimensions(url: string): Promise<ImageDimensionInfo | null> {
  if (typeof window === 'undefined' || !url) {
    return null;
  }
  return await new Promise<ImageDimensionInfo | null>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      if (!w || !h) {
        resolve(null);
        return;
      }
      resolve({ width: w, height: h, ratio: w / h });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function validateMobileBannerFile(file: File): Promise<{
  valid: boolean;
  error?: string;
  dimensions?: ImageDimensionInfo | null;
}> {
  if (!file.type.startsWith('image/') && !SUPPORTED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return {
      valid: false,
      error: 'Unsupported image format. Upload JPG, PNG, WEBP, or AVIF artwork.',
    };
  }

  const dims = await inspectImageFileDimensions(file);
  if (!dims) {
    if (file.type === 'image/svg+xml') {
      return { valid: true, dimensions: null };
    }
    return {
      valid: false,
      error: 'Could not read image dimensions. Please choose a valid JPG, PNG, or WEBP file.',
    };
  }

  if (dims.width < 400 || dims.height < 175) {
    return {
      valid: false,
      dimensions: dims,
      error: `Image dimensions too small (${dims.width} × ${dims.height} px). Recommended size is 2048 × 902 px (2.27:1).`,
    };
  }

  if (dims.ratio < MOBILE_BANNER_MIN_RATIO || dims.ratio > MOBILE_BANNER_MAX_RATIO) {
    return {
      valid: false,
      dimensions: dims,
      error: `Mobile banner must follow the 2.27:1 aspect ratio (recommended 2048 × 902 px). Uploaded artwork is ${dims.width} × ${dims.height} px (${dims.ratio.toFixed(2)}:1).`,
    };
  }

  return { valid: true, dimensions: dims };
}

export function formatDateTimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
