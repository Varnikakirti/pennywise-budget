import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

/** Profile pictures live in private storage; this turns a stored path into a short-lived link. */
export function useAvatarUrl(path: string | null): string | null {
  const q = useQuery({
    queryKey: ["avatar", path],
    enabled: path !== null && path !== "",
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      if (path === null) return null;
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
      if (error) return null;
      return data.signedUrl;
    },
  });
  return q.data ?? null;
}

export function initialsOf(name: string, fallback: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("");
  return letters === "" ? fallback.charAt(0).toUpperCase() : letters;
}

export function UserAvatar({
  path,
  name,
  email,
  className,
}: {
  path: string | null;
  name: string;
  email: string;
  className?: string;
}) {
  const url = useAvatarUrl(path);
  return (
    <span
      className={cn(
        "flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-soft-teal font-serif text-base font-semibold text-primary ring-2 ring-card",
        className,
      )}
    >
      {url ? (
        <img src={url} alt={name === "" ? "Profile picture" : `${name}'s profile picture`} className="size-full object-cover" />
      ) : (
        <span aria-hidden>{initialsOf(name, email)}</span>
      )}
    </span>
  );
}
