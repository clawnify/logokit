import data from "./data/resolve.gen.js";
import { domainCandidates, fold } from "./normalize.js";
import type { Query, Variant } from "./types.js";

interface Decoded {
  slugs: string[];
  slugIds: Map<string, number>;
  masks: number[];
  domains: Map<string, number>;
  names: Map<string, number>;
}

let decoded: Decoded | null = null;

/** Decode the packed index once, on first use. */
function idx(): Decoded {
  if (decoded) return decoded;

  const slugs = data.slugs.split("\n");
  const masks: number[] = new Array(slugs.length);
  for (let i = 0; i < slugs.length; i++) {
    masks[i] = parseInt(data.masks.slice(i * 4, i * 4 + 4), 36);
  }

  const pairs = (blob: string): Map<string, number> => {
    const m = new Map<string, number>();
    if (!blob) return m;
    for (const line of blob.split("\n")) {
      const sp = line.lastIndexOf(" ");
      m.set(line.slice(0, sp), Number(line.slice(sp + 1)));
    }
    return m;
  };

  decoded = {
    slugs,
    slugIds: new Map(slugs.map((s, i) => [s, i])),
    masks,
    domains: pairs(data.domains),
    names: pairs(data.names),
  };
  return decoded;
}

/** Number of brands in the bundled index. */
export const size = (): number => idx().slugs.length;

/** Every slug in the index. */
export const allSlugs = (): readonly string[] => idx().slugs;

/** Resolve a normalized query to a theSVG slug, or null. */
export function lookup(q: Query): string | null {
  const { domains, names, slugIds, slugs } = idx();

  if (q.domain) {
    for (const candidate of domainCandidates(q.domain)) {
      const id = domains.get(candidate);
      if (id !== undefined) return slugs[id];
    }
    // A bare domain label often *is* the slug: "linear.app" -> "linear".
    const label = fold(q.domain.split(".")[0]);
    if (slugIds.has(label)) return label;
    const byName = names.get(label);
    if (byName !== undefined) return slugs[byName];
    return null;
  }

  if (q.name) {
    if (slugIds.has(q.name)) return q.name;
    const id = names.get(q.name);
    if (id !== undefined) return slugs[id];
  }
  return null;
}

/** Variants available for a slug. */
export function variantsOf(slug: string): Variant[] {
  const { slugIds, masks } = idx();
  const id = slugIds.get(slug);
  if (id === undefined) return [];
  const mask = masks[id];
  return (data.variants as readonly string[]).filter((_, bit) => mask & (1 << bit)) as Variant[];
}

/** Whether a slug offers a given variant. */
export function hasVariant(slug: string, variant: Variant): boolean {
  const { slugIds, masks } = idx();
  const id = slugIds.get(slug);
  if (id === undefined) return false;
  const bit = (data.variants as readonly string[]).indexOf(variant);
  return bit >= 0 && (masks[id] & (1 << bit)) !== 0;
}
