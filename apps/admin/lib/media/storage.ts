import { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET, STORAGE_REMOVE_BATCH_SIZE } from "./constants";

export async function removeStorageFiles(
  supabase: SupabaseClient,
  filePaths: string[],
): Promise<{ removed: number; failed: string[] }> {
  const failed: string[] = [];
  let removed = 0;

  if (!filePaths || filePaths.length === 0) {
    return { removed: 0, failed: [] };
  }

  for (let i = 0; i < filePaths.length; i += STORAGE_REMOVE_BATCH_SIZE) {
    const batch = filePaths.slice(i, i + STORAGE_REMOVE_BATCH_SIZE);
    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove(batch);
    if (error) {
      console.error(`[Media Storage] Failed to remove batch starting at ${i}:`, error);
      failed.push(...batch);
    } else {
      removed += batch.length;
    }
  }

  return { removed, failed };
}

export function getPublicUrl(
  supabase: SupabaseClient,
  filePath: string,
): string {
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}
