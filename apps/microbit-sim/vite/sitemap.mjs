import { docsSitemap } from "../../../external/wendoo-lang/packages/docs/src/sitemap.ts";
import { sitemapDocsKeys } from "../src/docs/sitemap-keys.ts";
import { SITE_URL } from "../src/site.ts";

/** Writes the sitemap of the app and its standalone docs pages. */
export function sitemap() {
  return docsSitemap({ siteUrl: SITE_URL, docs: sitemapDocsKeys });
}
