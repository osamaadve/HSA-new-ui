import { type MediaFileItem, getPublicUrl } from "@/components/media/media-card"

/**
 * Extract a usable URL string from a MediaFileItem.
 * Handles both uploaded files (via storage path) and external URLs.
 */
export function getMediaFileUrl(file: MediaFileItem | null | undefined): string {
  if (!file) return ""
  if (file.source_type === "external_url" && file.external_url) {
    return file.external_url
  }
  if (file.file_path) {
    return getPublicUrl(file.file_path)
  }
  return ""
}

/**
 * Create a minimal MediaFileItem stub from a plain URL string.
 * This allows MediaPickerInline to display a thumbnail/preview for
 * URLs that were stored before the media picker was integrated.
 * Returns null for empty/falsy URLs.
 */
export function urlToMediaStub(url: string | null | undefined): MediaFileItem | null {
  if (!url) return null

  const isExternal = url.startsWith("http://") || url.startsWith("https://")
  const fileName = url.split("/").pop() || "image"

  const isVideo =
    /\.(mp4|webm|ogg|mov)$/i.test(url) ||
    url.includes("video")

  return {
    id: `stub-${url}`,
    file_name: fileName,
    original_file_name: fileName,
    file_path: isExternal ? null : url,
    file_size: 0,
    mime_type: isVideo ? "video/mp4" : "image/jpeg",
    file_type: isVideo ? "video" : "image",
    width: null,
    height: null,
    alt_text_ar: null,
    alt_text_en: null,
    title_ar: null,
    title_en: fileName,
    source_type: isExternal ? "external_url" : "upload",
    external_url: isExternal ? url : null,
    tags: [],
    is_public: true,
    is_active: true,
    created_at: "",
    updated_at: "",
    deleted_at: null,
    category_name_en: null,
    category_name_ar: null,
    category_slug: null,
    category_icon: null,
    folder_name: null,
  }
}
