/** Downscales large photos (phone cameras produce 3–8 MB) to keep IndexedDB small. Browser-only. */
export const MAX_IMAGE_DIMENSION = 2000;
export const COMPRESS_ABOVE_BYTES = 1.2 * 1024 * 1024;

export function targetSize(w: number, h: number, max = MAX_IMAGE_DIMENSION): { width: number; height: number } {
  if (w <= max && h <= max) return { width: w, height: h };
  const scale = max / Math.max(w, h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

export async function maybeCompressImage(file: File): Promise<{ bytes: ArrayBuffer; mime: string; fileName: string; compressed: boolean }> {
  const passthrough = async () => ({ bytes: await file.arrayBuffer(), mime: file.type, fileName: file.name, compressed: false });
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size <= COMPRESS_ABOVE_BYTES) return passthrough();
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = targetSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return passthrough();
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return passthrough();
    return { bytes: await blob.arrayBuffer(), mime: 'image/jpeg', fileName: file.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg', compressed: true };
  } catch {
    return passthrough();
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}
