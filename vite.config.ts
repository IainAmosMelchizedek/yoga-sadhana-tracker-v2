import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** Configures the production site path and offline application shell. */
export default defineConfig({
  base: "/yoga-sadhana-tracker-v2/",
  plugins: [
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
      },
    }),
  ],
});
