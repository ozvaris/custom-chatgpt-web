import { execFile } from "node:child_process";
import { stat, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { PNG } from "pngjs";

const execFileAsync = promisify(execFile);
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export interface ImageCropInput {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

export interface ImageDebugInfo {
  path: string;
  bytesOnDisk: number;
  declaredMimeType: string;
  fileSummary: string;
}

export function formatTimestamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day}-${hours}-${minutes}-${seconds}`;
}

export function normalizeTitle(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

export function getImageFiles(formData: FormData): File[] {
  const files = formData
    .getAll("images")
    .filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    throw new Error("En az bir PNG dosyasi gerekli.");
  }

  for (const file of files) {
    const lowerName = file.name.toLowerCase();
    const isPng = file.type === "image/png" || lowerName.endsWith(".png");

    if (!isPng) {
      throw new Error("Sadece PNG dosyalari desteklenir.");
    }
  }

  return files;
}

export function getImageCrops(
  formData: FormData,
  expectedCount: number,
): ImageCropInput[] {
  const raw = formData.get("crops");
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("Crop bilgileri gerekli.");
  }

  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed) || parsed.length !== expectedCount) {
    throw new Error("Crop bilgileri dosya sayisi ile eslesmiyor.");
  }

  return parsed.map((item, index) => {
    if (
      typeof item !== "object" ||
      item === null ||
      !("left" in item) ||
      !("right" in item) ||
      !("top" in item) ||
      !("bottom" in item)
    ) {
      throw new Error(`Crop bilgisi gecersiz: ${index + 1}. dosya.`);
    }

    const crop = item as Record<string, unknown>;
    const left = Number(crop.left);
    const right = Number(crop.right);
    const top = Number(crop.top);
    const bottom = Number(crop.bottom);

    if (
      !Number.isFinite(left) ||
      !Number.isFinite(right) ||
      !Number.isFinite(top) ||
      !Number.isFinite(bottom)
    ) {
      throw new Error(`Crop koordinatlari sayi olmali: ${index + 1}. dosya.`);
    }

    return { left, right, top, bottom };
  });
}

export function getPngSizeFromBytes(bytes: Buffer): ImageSize {
  if (bytes.length < 24) {
    throw new Error("PNG dosyasi cok kisa; header okunamadi.");
  }

  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error("PNG imzasi gecersiz.");
  }

  const ihdrChunkName = bytes.subarray(12, 16).toString("ascii");
  if (ihdrChunkName !== "IHDR") {
    throw new Error("PNG IHDR bolumu bulunamadi.");
  }

  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("PNG boyut bilgisi header icinde gecersiz.");
  }

  return { width, height };
}

export async function getImageDebugInfo(
  imagePath: string,
  originalFile: File,
): Promise<ImageDebugInfo> {
  const diskStats = await stat(imagePath);

  let fileSummary = "file komutu okunamadi";
  try {
    const { stdout } = await execFileAsync("file", ["-b", imagePath]);
    fileSummary = stdout.trim() || fileSummary;
  } catch {
    fileSummary = "file komutu basarisiz";
  }

  return {
    path: imagePath,
    bytesOnDisk: diskStats.size,
    declaredMimeType: originalFile.type || "(bos)",
    fileSummary,
  };
}

export function cropPngBuffer(
  sourceBytes: Buffer,
  crop: ImageCropInput,
  imageSize: ImageSize,
): Buffer {
  const left = Math.min(Math.max(0, Math.round(crop.left)), imageSize.width - 1);
  const top = Math.min(Math.max(0, Math.round(crop.top)), imageSize.height - 1);
  const right = Math.min(Math.max(left + 1, Math.round(crop.right)), imageSize.width);
  const bottom = Math.min(Math.max(top + 1, Math.round(crop.bottom)), imageSize.height);
  const width = right - left;
  const height = bottom - top;

  if (width <= 0 || height <= 0) {
    throw new Error("Crop alani pozitif genislik ve yukseklik icermeli.");
  }

  const decoded = PNG.sync.read(sourceBytes);
  const cropped = new PNG({ width, height });

  for (let row = 0; row < height; row += 1) {
    const sourceStart = ((top + row) * imageSize.width + left) * 4;
    const sourceEnd = sourceStart + width * 4;
    const targetStart = row * width * 4;
    decoded.data.copy(cropped.data, targetStart, sourceStart, sourceEnd);
  }

  return PNG.sync.write(cropped);
}

export async function cropImageToFile(
  sourceBytes: Buffer,
  cropPath: string,
  crop: ImageCropInput,
  imageSize: ImageSize,
  debugInfo: ImageDebugInfo,
): Promise<void> {
  const left = Math.min(Math.max(0, Math.round(crop.left)), imageSize.width - 1);
  const top = Math.min(Math.max(0, Math.round(crop.top)), imageSize.height - 1);
  const right = Math.min(Math.max(left + 1, Math.round(crop.right)), imageSize.width);
  const bottom = Math.min(Math.max(top + 1, Math.round(crop.bottom)), imageSize.height);

  try {
    const croppedBytes = cropPngBuffer(sourceBytes, crop, imageSize);
    await writeFile(cropPath, croppedBytes);
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "pngjs ile crop basarisiz oldu.";
    throw new Error(
      `Crop uygulanamadi. PNG boyutu ${imageSize.width}x${imageSize.height}, kullanilan alan ${left},${top} - ${right},${bottom}. Kaynak: ${debugInfo.path}. Disk boyutu: ${debugInfo.bytesOnDisk} byte. Dosya tipi: ${debugInfo.fileSummary}. Detay: ${detail}`,
    );
  }
}

export function mergePngBuffersVertically(buffers: Buffer[]): Buffer {
  if (buffers.length === 0) {
    throw new Error("Birlestirmek icin en az bir PNG gerekli.");
  }

  const decoded = buffers.map((buffer) => PNG.sync.read(buffer));
  const width = Math.max(...decoded.map((image) => image.width));
  const height = decoded.reduce((total, image) => total + image.height, 0);
  const merged = new PNG({ width, height });

  let offsetY = 0;
  for (const image of decoded) {
    for (let row = 0; row < image.height; row += 1) {
      const sourceStart = row * image.width * 4;
      const sourceEnd = sourceStart + image.width * 4;
      const targetStart = ((offsetY + row) * width) * 4;
      image.data.copy(merged.data, targetStart, sourceStart, sourceEnd);
    }

    offsetY += image.height;
  }

  return PNG.sync.write(merged);
}
