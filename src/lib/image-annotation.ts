export const MAX_LEARNER_IMAGE_DATA_URL_CHARS = 900_000;
const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpe?g|webp|gif);base64,/i;

export interface LearnerImageAttachment {
  dataUrl: string;
  name: string;
}

export function isSupportedLearnerImageDataUrl(value: string): boolean {
  return IMAGE_DATA_URL_PATTERN.test(value) && value.length <= MAX_LEARNER_IMAGE_DATA_URL_CHARS;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read that image file."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be decoded."));
    img.src = dataUrl;
  });
}

/**
 * Reads a learner-owned image file and guarantees a bounded data URL. Large
 * photos are downscaled/re-encoded in the browser so uploaded images never
 * exceed the Firestore/ink action payload budget and stay on the device unless
 * the learner explicitly shares a sketch (the projection drops images).
 */
export async function readLearnerImageFile(file: File): Promise<LearnerImageAttachment> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file (PNG, JPG, WebP, or GIF).");
  }
  if (file.type === "image/gif") {
    const raw = await readFileAsDataUrl(file);
    if (!isSupportedLearnerImageDataUrl(raw)) {
      throw new Error("That GIF is too large to annotate (max ~650 KB). Try a PNG or JPG.");
    }
    return { dataUrl: raw, name: file.name.slice(0, 100) };
  }

  const original = await readFileAsDataUrl(file);
  if (isSupportedLearnerImageDataUrl(original)) {
    return { dataUrl: original, name: file.name.slice(0, 100) };
  }

  const img = await loadImageElement(original);
  let maxDim = 1400;
  let quality = 0.82;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const encoded = canvas.toDataURL("image/jpeg", quality);
    if (isSupportedLearnerImageDataUrl(encoded)) {
      return { dataUrl: encoded, name: file.name.slice(0, 100) };
    }
    maxDim = Math.round(maxDim * 0.8);
    quality = Math.max(0.5, quality - 0.06);
  }
  throw new Error("That image is too large to annotate. Please choose a smaller image.");
}
