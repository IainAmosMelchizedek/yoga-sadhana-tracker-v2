import type { Plugin } from "vite";
import { aboutPractice } from "../src/content/about";

const APP_URL = "https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/";
const PRIVACY_URL = `${APP_URL}privacy.html`;

/**
 * Inserts the canonical About module content into the static application shell.
 * @param html Vite's source index HTML.
 * @returns HTML containing the About text before JavaScript executes.
 */
export function injectAboutContent(html: string): string {
  // Issue: crawlers without JavaScript miss About content that the app normally injects.
  // Rule: keep src/content/about.ts as the single source and insert it during the build.
  // Analysis: Vite transforms this document before emitting it, while the app still owns UI behavior.
  // Conclusion: replace only the empty About container and leave all other page markup intact.
  const aboutSection = html.match(
    /<section\b(?=[^>]*\bid="about-practice")[^>]*>\s*<\/section>/,
  )?.[0];
  if (!aboutSection) throw new Error("The About practice section is missing from index.html.");
  const openingTag = aboutSection.match(/^<section\b[^>]*>/)?.[0];
  if (!openingTag) throw new Error("The About practice section could not be transformed.");
  return html.replace(aboutSection, `${openingTag}\n${aboutPractice}\n</section>`);
}

/**
 * Creates a sitemap containing both published pages with the current build date.
 * @param builtAt Date used for both lastmod values.
 * @returns Sitemap XML.
 */
export function createSitemapXml(builtAt: Date = new Date()): string {
  const lastmod = builtAt.toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `  <url><loc>${APP_URL}</loc><lastmod>${lastmod}</lastmod></url>\n` +
    `  <url><loc>${PRIVACY_URL}</loc><lastmod>${lastmod}</lastmod></url>\n` +
    `</urlset>\n`;
}

/**
 * Adds static About content and a build-dated sitemap to the Vite output.
 * @returns Vite hooks for HTML transformation and sitemap generation.
 */
export function siteContentPlugin(): Plugin {
  return {
    name: "site-content",
    /** Injects About text into index.html before Vite emits the page. */
    transformIndexHtml(html) {
      return html.includes('id="about-practice"') ? injectAboutContent(html) : html;
    },
    /** Emits the sitemap as a static asset with the date of this production build. */
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: createSitemapXml(),
      });
    },
  };
}
