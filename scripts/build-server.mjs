// Bundles server.ts into a single plain-JS file (server.mjs) so the production
// server runs on any Node version without tsx or native TypeScript support.
// NODE_ENV is inlined as "production" so the bundle always serves dist/ and
// never starts the Vite dev server, regardless of the host environment.
// Output goes to the project root on purpose: server.ts resolves dist/ relative
// to its own directory.
import { build } from 'esbuild';

await build({
  entryPoints: ['server.ts'],
  outfile: 'server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  packages: 'external',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
});
