/** Image formats a provider can return. Only `svg` is a true vector. */
export type LogoFormat = "svg" | "png" | "ico";

/**
 * Variant names used by theSVG. `default` exists for every brand; the rest
 * are sparse, which is why the bundled index carries a per-brand bitmask.
 */
export type Variant =
  | "default"
  | "mono"
  | "color"
  | "light"
  | "dark"
  | "wordmark"
  | "wordmarkLight"
  | "wordmarkDark"
  | "wordmarkMono"
  | "line"
  | "icon"
  | "horizontal"
  | "lockup"
  | "lockupDark"
  | "logo"
  | "16"
  | "32"
  | "64"
  /** Shipped by logokit itself (see providers/curated.ts), not by theSVG. */
  | "solid";

/** A normalized lookup request. Exactly one of `domain` / `name` drives a hit. */
export interface Query {
  /** The caller's original input, untouched. */
  raw: string;
  /** Hostname, if the input parsed as a URL, domain, or email address. */
  domain: string | null;
  /** Folded lookup key, if the input read as a brand name. */
  name: string | null;
}

/**
 * A resolved logo.
 *
 * `format` is load-bearing, not cosmetic: the fallback providers serve raster
 * favicons, so a result is not guaranteed to be a vector. Check `vector` (or
 * pass `format: "vector"`) when scaling actually matters.
 */
export interface Logo {
  /** Direct, hotlinkable image URL. */
  url: string;
  format: LogoFormat;
  /** True only for real vector output. */
  vector: boolean;
  /** Name of the provider that produced this result. */
  source: string;
  /** theSVG slug, when the brand was found in the bundled index. */
  slug?: string;
  variant?: Variant;
  /** Pixel size requested, raster providers only. */
  size?: number;
  /**
   * Whether the URL was confirmed over the network.
   *
   * `logo()` is synchronous and never verifies, so it reports `false` for
   * providers that cannot be proven offline. `fetchLogo()` reports `true`.
   */
  verified: boolean;
  /**
   * What the next provider in the chain would have returned, resolved
   * recursively. Present whenever another provider can serve this query.
   *
   * `url` can be wrong even when resolution succeeded: the bundled index is a
   * snapshot, so a brand renamed upstream still resolves here and then 404s.
   * Nothing synchronous can detect that, and without somewhere to fall back an
   * `onError` handler can only hide the image — turning a stale entry into a
   * missing logo rather than a favicon.
   *
   * ```tsx
   * <img
   *   src={hit.url}
   *   onError={(e) => {
   *     if (hit.fallback) e.currentTarget.src = hit.fallback.url;
   *   }}
   * />
   * ```
   */
  fallback?: Logo;
}

/** A logo plus its downloaded bytes. Returned by `fetchLogo`. */
export interface FetchedLogo extends Logo {
  body: ArrayBuffer;
  /** Decoded markup, present only when `format` is `svg`. */
  svg?: string;
}

export interface ResolveOptions {
  /**
   * Ordered provider chain. First non-null result wins.
   * Defaults to `[theSVG(), gstatic()]`.
   */
  providers?: Provider[];
  /** Preferred variant. Ignored by providers that don't offer variants. */
  variant?: Variant;
  /** Pixel size hint for raster providers. Default `128`. */
  size?: number;
  /**
   * `"vector"` restricts the chain to providers that emit real SVG, so a miss
   * returns `null` instead of a raster favicon. Default `"any"`.
   */
  format?: "any" | "vector";
}

/**
 * A logo source.
 *
 * Providers are plain objects, and the chain is just an ordered array, so
 * adding a source is a local change with no registry to update.
 */
export interface Provider {
  /** Stable identifier, surfaced as `Logo.source`. */
  name: string;
  /** True if this provider emits real vector output. */
  vector: boolean;
  /** Build a candidate URL from the query. Must not perform I/O. */
  resolve(query: Query, options: Required<Pick<ResolveOptions, "variant" | "size">>): Logo | null;
  /**
   * Optional network-time check. Return false to reject a response and fall
   * through to the next provider — used to catch endpoints that answer with a
   * placeholder image instead of a clean error.
   */
  verify?(response: Response): boolean;
}
