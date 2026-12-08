import { defineConfig } from 'vite';

/**
 * Builds the hosting Worker's script (worker/index.ts) into `dist-worker/index.js`, one ES
 * module with no import, in the build job (`npm run build`). wrangler.jsonc uploads it with
 * `no_bundle`, so the deploy job, which holds the Cloudflare token, bundles nothing and runs no
 * code of the app's dependencies (docs/infra.md, "Deploy workflow security").
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist-worker',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
    sourcemap: false,
    lib: {
      entry: 'worker/index.ts',
      formats: ['es'],
      fileName: () => 'index.js',
    },
  },
});
