export interface MediaFile {
  id: string;
  folder_id: string | null;
  category_id: string | null;
  file_name: string;
  original_file_name: string;
  file_path: string | null;
  file_size: number;
  mime_type: string;
  file_type: "image" | "video" | "document" | "audio" | "other";
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  alt_text_ar: string | null;
  alt_text_en: string | null;
  title_ar: string | null;
  title_en: string | null;
  source_type: "upload" | "external_url";
  external_url: string | null;
  tags: string[];
  metadata: Record<string, unknown>;
  is_public: boolean;
  is_active: boolean;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  // Joined fields
  category_name_en?: string;
  category_name_ar?: string;
  category_slug?: string;
  category_icon?: string;
  folder_name?: string;
}

export interface MediaFileWithUsage extends MediaFile {
  usage: {
    services: Array<{
      service_id: string;
      usage_type: string;
      service_name: string;
    }>;
    products: Array<{
      product_id: string;
      usage_type: string;
      product_name: string;
    }>;
    knowledge: Array<{
      article_id: string;
      usage_type: string;
      article_title: string;
    }>;
  };
}

export interface MediaCategory {
  id: string;
  name_ar: string;
  name_en: string;
  slug: string;
  description: string | null;
  parent_id: string | null;
  icon: string | null;
  color: string | null;
  is_system: boolean;
  display_order: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  file_count?: number;
}

export interface MediaFolder {
  id: string;
  name: string;
  slug: string;
  parent_folder_id: string | null;
  category_id: string | null;
  description: string | null;
  color: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  file_count?: number;
  subfolder_count?: number;
  category_name?: string;
}

export interface ServiceMediaAssignment {
  id: string;
  service_catalog_id: string;
  media_file_id: string;
  usage_type: "thumbnail" | "gallery" | "video" | "document";
  display_order: number;
  is_primary: boolean;
  alt_text_ar: string | null;
  alt_text_en: string | null;
  created_at: string;
  file?: MediaFile;
}

export interface ProductMediaAssignment {
  id: string;
  product_id: string;
  media_file_id: string;
  usage_type: "thumbnail" | "gallery" | "video";
  display_order: number;
  is_primary: boolean;
  alt_text_ar: string | null;
  alt_text_en: string | null;
  created_at: string;
  file?: MediaFile;
}

export interface StorageUsage {
  active_files: number;
  active_bytes: number;
  active_formatted: string;
  trashed_files: number;
  trashed_bytes: number;
  trashed_formatted: string;
  physical_bytes: number;
  physical_formatted: string;
  max_bytes: number;
  max_formatted: string;
  usage_percent: number;
  by_type: Record<
    string,
    { count: number; bytes: number; formatted: string }
  >;
  by_category: Record<
    string,
    { count: number; bytes: number; formatted: string }
  >;
}

export interface MediaListMeta {
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface RpcResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: MediaListMeta;
}
