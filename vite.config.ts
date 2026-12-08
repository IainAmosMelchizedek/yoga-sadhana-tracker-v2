import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { siteContentPlugin } from "./tools/site-build";

/** Navigation URLs eligible for the app-shell fallback, including query strings. */
export const navigationFallbackAllowlist = [
  /^\/yoga-sadhana-tracker-v2\/(?:index\.html)?(?:\?.*)?$/,
];

/** Configures the production site path and offline application shell. */
export default defineConfig({
  base: "/yoga-sadhana-tracker-v2/",
  build: {
    rollupOptions: {
      input: {
        app: "index.html",
        privacy: "privacy.html",
      },
    },
  },
  plugins: [
    siteContentPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Yoga Sadhana Tracker",
        short_name: "Sadhana",
        description: "Track Shambhavi Mahamudra and Isha Kriya practice.",
        theme_color: "#060D1F",
        background_color: "#060D1F",
        display: "standalone",
        start_url: "/yoga-sadhana-tracker-v2/",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        // Issue: audio totals about 75 MB and playback needs the network.
        // Rule: precache the app shell only; never cache MP3 assets in the service worker.
        // Analysis: large audio files would delay installation and consume offline storage.
        // Conclusion: exclude the public audio folder and all MP3 files from precaching.
        globIgnores: ["**/audio/**", "**/*.mp3"],
        // Issue: navigation fallback can replace real files, including the sitemap, with the app.
        // Rule: serve the app fallback only for its root and index.html addresses.
        // Analysis: an allowlist leaves every other present or future file on its own route.
        // Conclusion: restrict fallback matching while preserving precached offline pages.
        navigateFallbackAllowlist: navigationFallbackAllowlist,
        runtimeCaching: [
          // Issue: third-party analytics scripts must work online without being stored offline.
          // Rule: force both analytics script origins through the network-only handler.
          // Analysis: a cache strategy could retain analytics code after the app goes offline.
          // Conclusion: analytics loads are never served from or written to a service-worker cache.
          {
            urlPattern: /^https:\/\/www\.googletagmanager\.com\/gtm\.js/,
            handler: "NetworkOnly",
          },
          {
            urlPattern: /^https:\/\/www\.clarity\.ms\/tag\//,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
});
