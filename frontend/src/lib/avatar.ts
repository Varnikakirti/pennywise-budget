import { supabase } from "@/integrations/supabase/client";

const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_BYTES = 3 * 1024 * 1024;

/** Uploads a profile picture to the signed-in user's private folder and returns its storage path. */
export async function uploadAvatar(userId: string, file: File, previousPath: string | null): Promise<string> {
  const ext = TYPES[file.type];
  if (ext === undefined) throw new Error("Please choose a PNG, JPG, WebP or GIF image.");
  if (file.size > MAX_BYTES) throw new Error("Please choose an image smaller than 3 MB.");
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw new Error(error.message);
  if (previousPath !== null && previousPath !== "") {
    await supabase.storage.from("avatars").remove([previousPath]);
  }
  return path;
}

export async function removeAvatar(path: string): Promise<void> {
  const { error } = await supabase.storage.from("avatars").remove([path]);
  if (error) throw new Error(error.message);
}
