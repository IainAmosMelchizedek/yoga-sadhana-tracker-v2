import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSitemapXml, injectAboutContent } from "../tools/site-build";
import { navigationFallbackAllowlist } from "../vite.config";

describe("static site build content", () => {
  it("injects the About module into the source index and keeps the author name visible", () => {
    const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const transformed = injectAboutContent(source);

    expect(transformed).toContain("This application is a record of my own daily sadhana.");
    expect(transformed).toContain("Build your own practice tracker");
    expect(transformed).toContain("Yoga Sadhana Tracker — Iain Melchizedek");
    expect(transformed).toContain('id="about-practice"');
  });

  it("keeps analytics in both page heads and masks all private practice data", () => {
    const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const privacy = readFileSync(new URL("../privacy.html", import.meta.url), "utf8");
    const googleTag =
      '<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-5S6WGXX9"></script>';
    const clarityTag = '})(window, document, "clarity", "script", "zpmkhfaozv");';

    for (const html of [app, privacy]) {
      expect(html.indexOf(googleTag)).toBeGreaterThan(html.indexOf("<head>"));
      expect(html).toContain(clarityTag);
    }
    expect(app.match(/data-clarity-mask="true"/g)).toHaveLength(8);
    expect(app).toContain('id="past-commitments"');
  });

  it("generates both canonical site URLs with the build date", () => {
    const sitemap = createSitemapXml(new Date("2026-12-08T23:59:00.000Z"));

    expect(sitemap).toContain(
      "<loc>https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/</loc><lastmod>2026-12-08</lastmod>",
    );
    expect(sitemap).toContain(
      "<loc>https://iainamosmelchizedek.github.io/yoga-sadhana-tracker-v2/privacy.html</loc><lastmod>2026-12-08</lastmod>",
    );
  });

  it("limits the navigation fallback to the app root and index, including query strings", () => {
    /** Checks Workbox's pathname-plus-query navigation input against the allowlist. */
    const matches = (url: string): boolean =>
      navigationFallbackAllowlist.some((pattern) => pattern.test(url));
    for (const url of [
      "/yoga-sadhana-tracker-v2/",
      "/yoga-sadhana-tracker-v2/index.html",
      "/yoga-sadhana-tracker-v2/?source=search",
      "/yoga-sadhana-tracker-v2/index.html?source=search",
    ]) expect(matches(url)).toBe(true);

    for (const url of [
      "/yoga-sadhana-tracker-v2/sitemap.xml",
      "/yoga-sadhana-tracker-v2/privacy.html",
      "/yoga-sadhana-tracker-v2/9ccc4cd355fa8609cbf0ae2cd5d63adc.txt",
      "/yoga-sadhana-tracker-v2/google5462567198b330d1.html",
      "/yoga-sadhana-tracker-v2/audio/sodarshan-16-minutes.mp3",
      "/yoga-sadhana-tracker-v2/future-file.html",
      "/yoga-sadhana-tracker-v2/index.html/extra",
      "/another-site/index.html",
    ]) expect(matches(url)).toBe(false);
  });
});
