// The only three VITE_ names allowed (owner, 2026-11-28, amended by T7); config/publicEnv.ts
// enforces it at build time, and the strict option below makes any other name a type error.
interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_LIVE_ROOM_ORIGIN?: string;
}
