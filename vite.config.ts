import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Build version: vYYYY.MM.DD-<shortsha>, e.g. v2026.10.16-a1b2c3d */
function buildVersion(): { version: string; sha: string; buildTime: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getUTCFullYear()}.${pad(now.getUTCMonth() + 1)}.${pad(now.getUTCDate())}`;
  let sha = 'nogit';
  try {
    sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
      .slice(0, 7) || 'nogit';
  } catch {
    /* not a git checkout (local agent tree) — date-only version */
  }
  return { version: `v${date}-${sha}`, sha, buildTime: now.toISOString() };
}

/**
 * Writes dist/version.json at the end of every production build.
 * The app fetches this with cache:'no-store' and compares it against the
 * baked-in __APP_VERSION__ — if they differ, an update prompt is shown.
 * Set CRITICAL_UPDATE=true in the build env to force a blocking prompt.
 * D-09 discipline: a critical flag must carry its reason — also set
 * CRITICAL_UPDATE_NOTE="<what this update fixes>". Without a note the
 * flag is downgraded to a normal update (loud warning below): users
 * are never hard-blocked for an unexplained "important issue", and
 * the client enforces the same law (lib/criticalUpdate).
 */
function versionJsonPlugin(info: { version: string; sha: string; buildTime: string }): Plugin {
  return {
    name: 'sanatani-version-json',
    apply: 'build',
    closeBundle() {
      const criticalRequested = process.env.CRITICAL_UPDATE === 'true';
      const criticalNote = (process.env.CRITICAL_UPDATE_NOTE || '').trim();
      if (criticalRequested && !criticalNote) {
        console.warn(
          '[version-json] ⚠️ CRITICAL_UPDATE=true without CRITICAL_UPDATE_NOTE — ' +
            'shipping as a NORMAL (non-blocking) update. A critical flag must carry its reason (D-09).',
        );
      }
      const critical = criticalRequested && criticalNote !== '';
      const manifest = {
        version: info.version,
        buildTime: info.buildTime,
        sha: info.sha,
        critical,
        ...(critical ? { criticalNote } : {}),
      };
      try {
        fs.writeFileSync(
          path.resolve(__dirname, 'dist/version.json'),
          JSON.stringify(manifest, null, 2) + '\n',
        );
        console.log(`[version-json] wrote dist/version.json ${info.version} critical=${manifest.critical}`);
      } catch (err) {
        console.warn('[version-json] failed to write dist/version.json', err);
      }
    },
  };
}

export default defineConfig(() => {
  // GitHub Pages serves project sites under /<repo>/ — set GITHUB_PAGES=true
  // in the deploy workflow so asset URLs and the PWA manifest resolve there.
  // Local dev and other hosts keep base '/'.
  const base = process.env.GITHUB_PAGES === 'true' ? '/Sanatani-Bandhan/' : '/';
  const ver = buildVersion();
  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(ver.version),
      __APP_BUILD_SHA__: JSON.stringify(ver.sha),
      __APP_BUILD_TIME__: JSON.stringify(ver.buildTime),
    },
    build: {
      rollupOptions: {
        output: {
          // @mlc-ai/web-llm is a 6.8MB CJS-only bundle. Its dynamic imports
          // were NOT splitting it out of the entry chunk (Rollup CJS interop),
          // which pushed the main chunk past the PWA precache limit and broke
          // production builds (2026-10-18). Force it into its own chunk —
          // it only ever loads when the user touches the on-device voice.
          manualChunks: {
            'web-llm': ['@mlc-ai/web-llm'],
            // Batch 4 first-load diet (2026-12-01): the former
            // 'margdarshan-content' and 'ai-draft-content' manual
            // groups were REMOVED. They backfired: Rollup captured the
            // manual members' shared dependencies (i18n translations +
            // the English dictionary via suggestions/moduleCopy, and
            // ai/lang/shared + all overlay data via deskPages/manual)
            // into those chunks, and because the entry statically
            // needs those shared modules, both chunks became
            // modulepreloaded first paint (2.3 MB + 0.6 MB raw).
            // The content itself was never boot-needed — every
            // consumer is already behind a lazy boundary
            // (MargdarshanCentre/PublicMargdarshan are lazy() routes;
            // the assistant reaches the manual via dynamic import).
            // Natural partitioning now keeps the content in lazy
            // chunks (still out of the precache — the glob takes only
            // assets/index-*.js — and still served via the /assets/**
            // StaleWhileRevalidate runtime cache on first use), while
            // the boot-needed shared modules sit on the entry side.
          },
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      versionJsonPlugin(ver),
      VitePWA({
        // 'prompt' (not 'autoUpdate'): the SW stages the new version in the
        // background and our UpdatePrompt component asks the user to apply it.
        // Silent auto-updates left users running stale code with no signal.
        registerType: 'prompt',
        injectRegister: 'script',
        includeAssets: [
          'favicon.png',
          'logo.png',
          'logo.svg',
          'logo-light.svg',
          'logo-dark.svg',
          'icon.png',
          'icon-16x16.png',
          'icon-32x32.png',
          'icon-48x48.png',
          'icon-72x72.png',
          'icon-96x96.png',
          'icon-128x128.png',
          'icon-144x144.png',
          'icon-152x152.png',
          'icon-180x180.png',
          'icon-192x192.png',
          'icon-384x384.png',
          'icon-512x512.png'
        ],
        workbox: {
          // F1 precache diet (QUEUED #38 scale audit): shell only — HTML,
          // CSS, manifest, root icons/logos, and the entry chunk. Lazy
          // feature chunks arrive via the /assets/** StaleWhileRevalidate
          // runtime cache below on first use. First install drops from
          // ~28 MB to ~3-5 MB, so Spark hosting egress (360 MB/day)
          // stops capping new installs at ~12/day.
          globPatterns: [
            '**/*.html',
            '**/*.css',
            '**/*.webmanifest',
            '*.{ico,png,svg}',
            'assets/index-*.js',
          ],
          // web-llm is a 5.9MB on-demand chunk (dynamic import only when the
          // user enables the on-device voice). Precaching it would force every
          // devotee to download it; it loads lazily via import() instead.
          globIgnores: ['**/web-llm-*.js'],
          maximumFileSizeToCacheInBytes: 6500000,
          // M-6: base-relative fallback — absolute '/index.html' 404s under
          // the GitHub Pages /Sanatani-Bandhan/ subpath.
          navigateFallback: `${base}index.html`,
          // Google sign-in law (2026-12-05): the Firebase auth handler
          // lives on the SAME origin as the app (authDomain is
          // sanatanibandhan.web.app), so the SW must never answer /__/
          // navigations with the SPA fallback — Workbox would serve
          // index.html, the router would show its 404, and the Google
          // popup would die before any prompt appears. The denylist
          // lets every Firebase reserved path (/__/auth/handler,
          // /__/firebase/*, ...) pass through to the network untouched.
          navigateFallbackDenylist: [/^\/__\//],
          runtimeCaching: [
            {
              // Bulletproof updates: version.json must NEVER be served from
              // any cache — it is the handshake that detects stale deploys
              // (e.g. Firebase CDN edge inconsistency). NetworkOnly, and the
              // app treats failure as "no update info" (offline-safe).
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.origin && url.pathname.endsWith('/version.json'),
              handler: 'NetworkOnly',
            },
            {
              // Bahi-Khata Seva Phase 2: the OCR "Reading Pack" (engine
              // core + ben/hin/eng data, ~10 MB one-time) lives under
              // /ocr/*. CacheFirst so a goshala courtyard with no signal
              // can still scan register pages fully offline. Must come
              // BEFORE the same-origin NetworkFirst rule below.
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.origin && url.pathname.includes('/ocr/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'ocr-reading-pack',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // F1 (QUEUED #38): hashed build chunks under /assets/** —
              // StaleWhileRevalidate so repeat visits are instant from
              // cache while new deploys flow in; hashed names make stale
              // entries harmless (a new build references new names).
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.origin && url.pathname.includes('/assets/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'app-chunks',
                expiration: {
                  maxEntries: 320,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // <== 30 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // M-7: scoped to SAME-ORIGIN app assets only. The old /.*/i
              // catch-all cached Firestore (*.googleapis.com) and /api
              // responses for 30 days — stale financial/ledger data served
              // as fresh. Those origins are never cached now.
              urlPattern: ({ url }: { url: URL }) =>
                url.origin === self.origin && !url.pathname.startsWith('/api'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'app-assets',
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // <== 30 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            }
          ]
        },
        manifest: {
          name: 'Sanatani Bandhan',
          short_name: 'Bandhan',
          description: 'Digital command platform for Mandirs, Goshalas, Ashrams, Gurukuls and Sanghas',
          theme_color: '#ea580c',
          background_color: '#1c1917',
          display: 'standalone',
          orientation: 'portrait',
          start_url: base,
          scope: base,
          icons: [
            {
              src: 'icon-16x16.png',
              sizes: '16x16',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-32x32.png',
              sizes: '32x32',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-48x48.png',
              sizes: '48x48',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-72x72.png',
              sizes: '72x72',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-96x96.png',
              sizes: '96x96',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-128x128.png',
              sizes: '128x128',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-144x144.png',
              sizes: '144x144',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-152x152.png',
              sizes: '152x152',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-180x180.png',
              sizes: '180x180',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable'
            },
            {
              src: 'icon-384x384.png',
              sizes: '384x384',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        }
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Proxy API calls to the Express backend during local development.
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
      },
    },
  };
});
