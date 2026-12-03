// The room's only VITE_ name (owner, 2026-11-28, T7); config/roomEnv.ts enforces it at build
// time, and the strict option below makes any other name a type error.
interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_APP_ORIGIN?: string;
}
