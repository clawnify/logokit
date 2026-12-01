import { normalize } from "./normalize.js";
import { curated } from "./providers/curated.js";
import { gstatic } from "./providers/gstatic.js";
import { theSVG } from "./providers/thesvg.js";
import type { FetchedLogo, Logo, Provider, ResolveOptions } from "./types.js";

export type {
  FetchedLogo,
  Logo,
  LogoFormat,
  Provider,
  Query,
  ResolveOptions,
  Variant,
} from "./types.js";
export { curated, curatedVariant, CURATED } from "./providers/curated.js";
export { gstatic, GSTATIC_SIZES } from "./providers/gstatic.js";
export { theSVG, THESVG_ORIGIN, THESVG_JSDELIVR } from "./providers/thesvg.js";
export { normalize, fold, domainCandidates } from "./normalize.js";
export { allSlugs, hasVariant, lookup, size as brandCount, variantsOf } from "./registry.js";

/**
 * logokit's own marks for the few variants upstream lacks, theSVG for real
 * vectors, Google's favicon service for everything else.
 */
export const defaultProviders = (): Provider[] => [curated(), theSVG(), gstatic()];

function chain(options: ResolveOptions): Provider[] {
  const providers = options.providers ?? defaultProviders();
  return options.format === "vector" ? providers.filter((p) => p.vector) : providers;
}

/**
 * Resolve a brand to a logo URL. Synchronous — no network.
 *
 * Accepts a domain, URL, email address, or brand name.
 *
 * ```ts
 * logo("stripe.com")      // svg  · thesvg
 * logo("Stripe")          // svg  · thesvg
 * logo("ceo@acme-inc.io") // png  · gstatic  (unverified)
 * ```
 *
 * The raster tier cannot be checked without a request, so its results carry
 * `verified: false`. That's the right trade for `<img src>`, where the browser
 * does the fetch and `onError` handles a miss. Use {@link fetchLogo} when you
 * need to know before rendering.
 */
export function logo(input: string, options: ResolveOptions = {}): Logo | null {
  const query = normalize(input);
  if (!query.domain && !query.name) return null;

  const resolveOpts = {
    variant: options.variant ?? ("default" as const),
    size: options.size ?? 128,
  };

  // Attach the rest of the chain as `fallback`. Resolution succeeding doesn't
  // mean the URL is live — the bundled index is a snapshot, and a brand renamed
  // upstream still resolves here. Handing the caller the next candidate is the
  // only way a synchronous API can degrade to a favicon instead of to nothing.
  const walk = (providers: Provider[]): Logo | null => {
    for (let i = 0; i < providers.length; i++) {
      const hit = providers[i].resolve(query, resolveOpts);
      if (!hit) continue;
      const fallback = walk(providers.slice(i + 1));
      return fallback ? { ...hit, fallback } : hit;
    }
    return null;
  };

  return walk(chain(options));
}

/** Just the URL, for callers that don't need the metadata. */
export const logoUrl = (input: string, options: ResolveOptions = {}): string | null =>
  logo(input, options)?.url ?? null;

/**
 * Resolve a brand and download the image, confirming it really exists.
 *
 * Walks the chain and returns the first provider whose response passes its own
 * `verify` check, so a provider that answers a miss with a placeholder image
 * falls through instead of returning a grey globe.
 *
 * Note: Google's favicon endpoint sends no CORS headers, so this works
 * server-side but not from a browser. `logo()` + `<img src>` works everywhere.
 */
export async function fetchLogo(
  input: string,
  options: ResolveOptions & { signal?: AbortSignal } = {}
): Promise<FetchedLogo | null> {
  const query = normalize(input);
  if (!query.domain && !query.name) return null;

  const resolveOpts = {
    variant: options.variant ?? ("default" as const),
    size: options.size ?? 128,
  };

  for (const provider of chain(options)) {
    const candidate = provider.resolve(query, resolveOpts);
    if (!candidate) continue;

    let response: Response;
    try {
      response = await fetch(candidate.url, { signal: options.signal });
    } catch {
      continue; // network error for this provider — try the next one
    }

    const ok = provider.verify ? provider.verify(response) : response.ok;
    if (!ok) continue;

    const body = await response.arrayBuffer();
    return {
      ...candidate,
      verified: true,
      body,
      svg:
        candidate.format === "svg" ? new TextDecoder().decode(body) : undefined,
    };
  }
  return null;
}
