/**
 * Raster-only entry point: `@clawnify/logokit/gstatic`.
 *
 * Same favicon tier as the full package, without loading the 6,492-brand
 * index — nothing here imports it. Bundlers tree-shake the index away anyway,
 * but Node and Workers evaluate the whole module graph at import time, so the
 * main entry costs ~9ms and ~1.5MB of heap per cold start whether or not you
 * ever resolve a brand. This entry costs ~0.8ms and ~62KB.
 *
 * Reach for it when you only ever wanted favicons. If you want real vectors
 * where they exist, use the main entry — that's the point of the library.
 *
 * ```ts
 * import { logo } from "@clawnify/logokit/gstatic";
 * logo("stripe.com"); // { format: "png", source: "gstatic", ... }
 * ```
 */
import { normalize } from "./normalize.js";
import { gstatic, type GstaticOptions } from "./providers/gstatic.js";
import type { FetchedLogo, Logo } from "./types.js";

export { gstatic, GSTATIC_SIZES } from "./providers/gstatic.js";
export { normalize, fold, domainCandidates } from "./normalize.js";
export type { FetchedLogo, Logo, LogoFormat, Provider, Query } from "./types.js";

export interface RasterOptions extends GstaticOptions {
  /** Pixel size hint. Snapped to a size the endpoint actually renders. */
  size?: number;
}

/**
 * Resolve a domain to a favicon URL. Synchronous, no network.
 *
 * Always returns `format: "png"` and `verified: false` — whether the domain
 * has an icon can only be learned by asking. Returns `null` for input that
 * isn't a domain, since this tier has no way to resolve a bare brand name.
 */
export function logo(input: string, options: RasterOptions = {}): Logo | null {
  const query = normalize(input);
  if (!query.domain) return null;
  return gstatic(options).resolve(query, {
    variant: "default",
    size: options.size ?? 128,
  });
}

/** Just the URL. */
export const logoUrl = (input: string, options: RasterOptions = {}): string | null =>
  logo(input, options)?.url ?? null;

/**
 * Resolve and download, confirming the icon really exists.
 *
 * A miss answers `404` with a valid grey-globe PNG body, so this gates on
 * status — returning the globe would look like success to any caller checking
 * only whether bytes arrived.
 *
 * The endpoint sends no CORS headers, so this works server-side but not from a
 * browser. Use `logo()` + `<img src>` there.
 */
export async function fetchLogo(
  input: string,
  options: RasterOptions & { signal?: AbortSignal } = {}
): Promise<FetchedLogo | null> {
  const candidate = logo(input, options);
  if (!candidate) return null;

  let response: Response;
  try {
    response = await fetch(candidate.url, { signal: options.signal });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  return { ...candidate, verified: true, body: await response.arrayBuffer() };
}
