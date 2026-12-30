import { defineConfig } from 'vite';

// The label engine for Node, used by ../cli/label. Everything is bundled except
// the native canvas and the font files, which are read from node_modules.
export default defineConfig({
  ssr: { noExternal: true, external: ['@napi-rs/canvas'] },
  build: { ssr: 'src/cli/record.ts', outDir: 'dist-cli', target: 'node24', rollupOptions: { output: { entryFileNames: 'record.mjs' } } },
});
