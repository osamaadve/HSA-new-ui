export const MEDIA_SIZE_LIMITS = {
  image: 10 * 1024 * 1024, // 10MB
  video: 100 * 1024 * 1024, // 100MB
  document: 25 * 1024 * 1024, // 25MB
  audio: 50 * 1024 * 1024, // 50MB
} as const;

export const MEDIA_MIME_TYPES = {
  image: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/svg+xml",
  ],
  video: ["video/mp4", "video/webm", "video/quicktime"],
  document: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "text/markdown",
    "text/html",
  ],
  audio: ["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm"],
} as const;

export const ALL_ALLOWED_MIME_TYPES = [
  ...MEDIA_MIME_TYPES.image,
  ...MEDIA_MIME_TYPES.video,
  ...MEDIA_MIME_TYPES.document,
  ...MEDIA_MIME_TYPES.audio,
] as const;

export const STORAGE_BUCKET = "tenant-media" as const;

export const STORAGE_REMOVE_BATCH_SIZE = 100;

export const TRASH_RETENTION_DAYS = 30;

export const SYSTEM_CATEGORY_SLUGS = [
  "service_images",
  "product_images",
  "user_avatars",
  "knowledge_docs",
  "chat_files",
  "ticket_attachments",
  "branding",
  "videos",
  "general",
] as const;

export type SystemCategorySlug = (typeof SYSTEM_CATEGORY_SLUGS)[number];

export function getFileType(
  mimeType: string,
): "image" | "video" | "document" | "audio" | "other" {
  for (const [type, mimes] of Object.entries(MEDIA_MIME_TYPES)) {
    if ((mimes as readonly string[]).includes(mimeType)) {
      return type as "image" | "video" | "document" | "audio";
    }
  }
  return "other";
}

export function getMaxFileSize(mimeType: string): number {
  const type = getFileType(mimeType);
  return MEDIA_SIZE_LIMITS[type as keyof typeof MEDIA_SIZE_LIMITS] ?? MEDIA_SIZE_LIMITS.document;
}

export function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, "_")
    .replace(/_+/g, "_")
    .substring(0, 200);
}

export function buildStoragePath(
  tenantId: string,
  categorySlug: string | null,
  folderId: string | null,
  uuid: string,
  sanitizedFileName: string,
): string {
  if (folderId) {
    return `${tenantId}/folders/${folderId}/${uuid}-${sanitizedFileName}`;
  }
  return `${tenantId}/${categorySlug || "general"}/${uuid}-${sanitizedFileName}`;
}
