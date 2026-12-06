import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// The release number shown in About (src/env.d.ts declares it): one place to change it, package.json.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * The first screen (the home page, and the loading screen of a share link) is set in Inter and
 * Space Grotesk. Their files are named only inside the stylesheet, so the browser asked for them
 * after the whole stylesheet had arrived and the page had been laid out, and the headline was
 * first painted in a stand-in face and then redrawn. Preloading the two (their Latin files, the
 * ones a page in English uses) starts them with the stylesheet. Nothing more is downloaded than
 * before: every visit used all four faces. Manrope (the tracker) and JetBrains Mono are found as
 * before. The names carry a hash, so the links are written at build time from the bundle.
 */
function preloadFirstFonts(): Plugin {
  const FIRST = [/^assets\/inter-latin-wght-normal-[\w-]+\.woff2$/, /^assets\/space-grotesk-latin-wght-normal-[\w-]+\.woff2$/];
  return {
    name: 'apsis-preload-first-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, context) => Object.keys(context.bundle ?? {})
        .filter((file) => FIRST.some((name) => name.test(file)))
        .map((file) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `./${file}`, crossorigin: true }, injectTo: 'head' })),
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preloadFirstFonts()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  worker: { format: 'es' },
  // Split, but never so that a click waits (see "Loading in pieces" in CLAUDE.md):
  //   - three.js and satellite.js in files of their own: they change far less often than the
  //     app, so after a deploy a returning visitor downloads only the app's own code again;
  //   - the optional features (src/features/), fetched in parallel straight after start-up by
  //     main.ts (dynamic imports) and installed the moment they arrive;
  //   - a few on-click pieces (the QR code, the contact timeline) fetched in idle moments;
  //   - "shared": every module that the first file needs AND a feature imports too (the 3D
  //     models, the inspector, the ephemerides, dom.ts…). Left to itself the bundler made one
  //     file for each different set of importers, and the page asked for eighteen scripts at
  //     once before it could start, half of them under 3 kB (a speed pass, Dec 2026). They are
  //     all needed before the first frame anyway, so one file costs nothing in laziness. The
  //     `$initial` tag keeps it to what the first file loads: a group without it pulled modules
  //     only a feature uses into the start (and, tried with manualChunks, three.js into the
  //     features).
  //
  // cssTarget: stylesheets write `backdrop-filter` only; naming real browsers here makes the
  // minifier add `-webkit-backdrop-filter` for Safari before 18. The two used to be written side
  // by side, unprefixed first, and the minifier then kept ONLY the prefixed one: Chrome and
  // Firefox, which know only the unprefixed one, drew every frosted panel on the live site
  // without its blur (the dev server does not minify, which hid it). Do not write the prefixed
  // one by hand again. Check a build with: grep -o "[^-]backdrop-filter" dist/assets/*.css | wc -l
  build: {
    target: 'es2022',
    cssTarget: ['chrome111', 'firefox111', 'safari15'],
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: 'sgp4', test: /node_modules[\\/]satellite\.js[\\/]/, priority: 2 },
            { name: 'shared', tags: ['$initial'], minShareCount: 2, priority: 1 },
          ],
        },
      },
    },
  },
});
