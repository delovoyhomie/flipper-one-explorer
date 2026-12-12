import { build } from 'esbuild'
await build({
  entryPoints: ['src/index.js'],
  outfile: 'docs/one.js',
  minify: true,
  format: 'iife',
  bundle: true,
  target: ['es2020', 'safari15'],
  legalComments: 'eof',
})
