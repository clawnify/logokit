import data from "./data/meta.gen.js";
import { allSlugs } from "./registry.js";

/**
 * Per-brand metadata. Imported separately (`logokit/meta`) so callers that only
 * need URLs don't pay for it.
 */
export interface BrandMeta {
  slug: string;
  /** Display name, e.g. "GitHub". */
  title: string;
  /** Brand colour as a 6-digit hex string without `#`, when known. */
  hex: string | null;
  /**
   * License recorded upstream for this specific mark.
   *
   * Values vary widely — `MIT`, `CC0-1.0`, `CC-BY-ND-2.0`, `Proprietary`,
   * `Trademark`, `Unknown`, and free-text terms all appear. Read it before
   * redistributing; see NOTICE.md.
   */
  license: string;
}

let cache: Map<string, BrandMeta> | null = null;

function table(): Map<string, BrandMeta> {
  if (cache) return cache;
  const slugs = allSlugs();
  const titles = data.titles.split("\n");
  const m = new Map<string, BrandMeta>();
  for (let i = 0; i < slugs.length; i++) {
    const hex = data.hexes.slice(i * 6, i * 6 + 6);
    m.set(slugs[i], {
      slug: slugs[i],
      title: titles[i] ?? slugs[i],
      hex: hex.includes("-") ? null : hex,
      license: data.licenses[parseInt(data.licenseIds.slice(i * 2, i * 2 + 2), 36)] ?? "Unknown",
    });
  }
  cache = m;
  return m;
}

/** Metadata for a slug, or null if the slug isn't in the index. */
export const meta = (slug: string): BrandMeta | null => table().get(slug) ?? null;

/** Every distinct license string present in the index. */
export const licenses = (): readonly string[] => data.licenses;
