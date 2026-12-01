import { lookup } from "../registry.js";
import type { Provider, Variant } from "../types.js";

/**
 * Marks logokit ships itself, for variants the upstream registry lacks.
 *
 * theSVG's WhatsApp `default` is the green ring with an unfilled phone path,
 * which every renderer paints black: on a dark background the phone vanishes,
 * and `light` / `dark` are one-colour. `solid` keeps theSVG's shape and
 * adds a background: the bubble's outer contour filled in the brand green
 * (#25D366) behind it, with the ring and the phone in white. Built from
 * theSVG's own paths, not redrawn.
 *
 * Entries are SVG source, served as `data:` URLs so there is nothing to host.
 * Add one only for a variant that is missing or broken upstream.
 */
export const CURATED: Record<string, Partial<Record<Variant, string>>> = {
  whatsapp: {
    solid: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 720"><title>WhatsApp</title><path fill="#25d366" d="M360 0C161.18 0 0 161.18 0 360c0 65.41 17.45 126.75 47.94 179.61L0 720l187.02-44.21C238.36 703.97 297.3 720 360 720c198.82 0 360-161.18 360-360S558.82 0 360 0Z"/><path fill="#fff" d="M360 0C161.18 0 0 161.18 0 360c0 65.41 17.45 126.75 47.94 179.61L0 720l187.02-44.21C238.36 703.97 297.3 720 360 720c198.82 0 360-161.18 360-360S558.82 0 360 0m0 655.52c-60.17 0-116.13-17.98-162.82-48.87L86.69 634.79l30.99-105.61c-33.53-47.93-53.2-106.26-53.2-169.19C64.48 196.78 196.79 64.47 360 64.47s295.52 132.31 295.52 295.52S523.21 655.51 360 655.51Z"/><path fill="#fff" d="m444.35 407.52 87.1 41.06c4 1.88 6.56 5.94 6.2 10.34-.94 11.46-5.54 34.43-26.13 55.02-58.12 58.12-162.49-7.64-166.74-10.18-25.67-13.79-50.06-32.24-73.19-55.36-23.12-23.12-41.58-47.52-55.37-73.19-2.55-4.24-68.31-108.61-10.18-166.74 20.59-20.59 43.56-25.19 55.02-26.13 4.41-.36 8.46 2.2 10.34 6.2l41.07 87.1c1.94 4.12 1.09 9.02-2.13 12.24l-30.61 30.61c-6.62 6.62-8.56 16.93-4 25.11 11.17 20.03 26.19 39.32 43.59 57.07 17.75 17.4 37.04 32.43 57.07 43.59 8.18 4.56 18.48 2.62 25.11-4l30.61-30.61c3.22-3.22 8.12-4.08 12.24-2.13"/></svg>',
  },
};

/** The slugs and variants {@link curated} can serve. */
export function curatedVariant(slug: string, variant: Variant): string | null {
  return CURATED[slug]?.[variant] ?? null;
}

/**
 * Answers only when the requested variant is one logokit ships for that brand,
 * so it is safe at the head of any chain: every other request falls through.
 */
export function curated(): Provider {
  return {
    name: "logokit",
    vector: true,
    resolve(query, { variant }) {
      const slug = lookup(query);
      if (!slug) return null;
      const svg = curatedVariant(slug, variant);
      if (!svg) return null;
      return {
        url: `data:image/svg+xml,${encodeURIComponent(svg)}`,
        format: "svg",
        vector: true,
        source: "logokit",
        slug,
        variant,
        // Bundled source: nothing on the network can make it miss.
        verified: true,
      };
    },
  };
}
