import type { Provider } from "../types.js";

/**
 * Sizes the endpoint actually renders.
 *
 * Anything outside this set (160, 192, 512, …) still answers `200 OK` but
 * silently returns a 16x16 placeholder, so requested sizes are snapped to the
 * nearest supported value rather than passed through.
 */
export const GSTATIC_SIZES = [16, 24, 32, 48, 64, 96, 128, 256] as const;

const snap = (size: number): number =>
  GSTATIC_SIZES.reduce((best, s) =>
    Math.abs(s - size) < Math.abs(best - size) ? s : best
  );

export interface GstaticOptions {
  /** Shard host, `t0`–`t3`. Default `t0`. */
  host?: "t0" | "t1" | "t2" | "t3";
}

/**
 * Google's favicon service — universal raster coverage for any live domain.
 *
 * This is a fallback tier, not a logo source: it returns **PNG favicons, never
 * vectors**, and only resolves brands identified by domain.
 *
 * Two behaviours worth knowing about:
 *
 * - A miss answers `404` but still sends a valid PNG body (a generic grey
 *   globe). Code that only checks "did bytes arrive?" renders the globe and
 *   reports success, so `verify` gates on status instead.
 * - The endpoint sends no CORS headers. `<img src>` works anywhere;
 *   `fetchLogo()` against it works server-side but not from a browser.
 */
export function gstatic(options: GstaticOptions = {}): Provider {
  const host = options.host ?? "t0";

  return {
    name: "gstatic",
    vector: false,
    resolve(query, { size }) {
      if (!query.domain) return null; // needs a domain; a brand name is not enough

      const px = snap(size);
      const url =
        `https://${host}.gstatic.com/faviconV2` +
        `?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL` +
        `&size=${px}&url=${encodeURIComponent(`https://${query.domain}`)}`;

      return {
        url,
        format: "png",
        vector: false,
        source: "gstatic",
        size: px,
        // Whether the domain has an icon can only be learned over the network.
        verified: false,
      };
    },
    // 404 carries a placeholder PNG body — trust the status, not the bytes.
    verify: (response) => response.ok,
  };
}
