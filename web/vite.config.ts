import preact from '@preact/preset-vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // The site is deployed to a subfolder.
  base: './',
  // The data files of the pipeline, served in development and copied into the build.
  publicDir: '../pipeline/data/network',
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [preact()],
  test: {
    // Until the first tests are written, with the decoder of the data files.
    passWithNoTests: true,
  },
})
