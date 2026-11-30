// The only VITE_ name allowed (owner, 2026-11-28, amended by T7 and by the auth layer, which
// removed the Supabase pair); config/publicEnv.ts enforces it at build time, and the strict
// option below makes any other name a type error.
interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_LIVE_ROOM_ORIGIN?: string;
}
