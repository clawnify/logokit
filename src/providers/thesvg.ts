import { hasVariant, lookup } from "../registry.js";
import type { Provider } from "../types.js";

/** Origin serving theSVG icons. CORS-open, cached for 10 minutes. */
export const THESVG_ORIGIN = "https://thesvg.org";

/** Public CDN mirror of the same files. */
export const THESVG_JSDELIVR =
  "https://cdn.jsdelivr.net/gh/glincker/thesvg@main/public";

export interface TheSvgOptions {
  /**
   * Origin to build URLs against. Use `THESVG_JSDELIVR` for the CDN mirror, or
   * point at your own copy of the icon tree. Default `THESVG_ORIGIN`.
   */
  origin?: string;
}

/**
 * theSVG — 6,492 brand marks as real SVG.
 *
 * Resolution is entirely offline: the bundled index maps domains and brand
 * names to slugs, so a miss costs nothing and never burns a request.
 */
export function theSVG(options: TheSvgOptions = {}): Provider {
  const origin = (options.origin ?? THESVG_ORIGIN).replace(/\/+$/, "");

  return {
    name: "thesvg",
    vector: true,
    resolve(query, { variant }) {
      const slug = lookup(query);
      if (!slug) return null;

      // Fall back to `default` rather than emitting a URL we know 404s.
      const v = hasVariant(slug, variant) ? variant : "default";

      return {
        url: `${origin}/icons/${slug}/${v}.svg`,
        format: "svg",
        vector: true,
        source: "thesvg",
        slug,
        variant: v,
        // The index is generated from the registry, so a hit is authoritative.
        verified: true,
      };
    },
  };
}
