import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;

export type VoltRole =
  | "OWNER" | "ADMIN" | "SENIOR_MODERATOR"
  | "MODERATOR" | "SUPPORT" | "DEVELOPER";

export const ROLE_LABELS: Record<VoltRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  SENIOR_MODERATOR: "Senior Moderator",
  MODERATOR: "Moderator",
  SUPPORT: "Support",
  DEVELOPER: "Developer"
};
