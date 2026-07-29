import type { Query } from "./types.js";

/** Fold a display name to a lookup key. Must match scripts/build-index.mjs. */
export const fold = (s: string): string =>
  s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Looks like a hostname: at least one dot, no whitespace, plausible TLD. */
const DOMAINISH = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

/**
 * Turn arbitrary user input into a lookup query.
 *
 * Accepts a URL, a bare domain, an email address, or a brand name — the three
 * shapes a caller realistically has on hand.
 */
export function normalize(input: string): Query {
  const raw = input;
  let s = input.trim();

  // An email address carries the company domain, which is often all a caller has.
  const at = s.lastIndexOf("@");
  if (at > 0 && !s.includes("://")) s = s.slice(at + 1);

  if (s.includes("://")) {
    try {
      s = new URL(s).hostname;
    } catch {
      /* fall through and treat as a name */
    }
  }

  s = s.replace(/^\/+|\/+$/g, "");

  if (DOMAINISH.test(s)) {
    return { raw, domain: s.replace(/^www\./i, "").toLowerCase(), name: null };
  }
  const name = fold(s);
  return { raw, domain: null, name: name || null };
}

/**
 * A hostname plus its parent domains, most specific first.
 *
 * `docs.stripe.com` -> `["docs.stripe.com", "stripe.com"]`
 *
 * Stopping at two labels would mangle multi-part suffixes like `bbc.co.uk`,
 * but candidates are only ever accepted on an index hit, so an over-stripped
 * `co.uk` simply misses and costs nothing.
 */
export function domainCandidates(domain: string): string[] {
  const parts = domain.split(".");
  const out: string[] = [];
  for (let i = 0; i + 2 <= parts.length; i++) out.push(parts.slice(i).join("."));
  return out;
}
