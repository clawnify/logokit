#!/usr/bin/env node
/**
 * Generates the bundled brand index from theSVG's public registry.
 *
 * Source of truth: https://thesvg.org/api/registry.json
 *
 * The registry lists a `url` (brand homepage) per icon, which is how we build
 * the domain -> slug map. That mapping is NOT injective: ~500 open-source
 * projects all cite github.com, ~630 Azure product icons all cite
 * azure.microsoft.com, and so on. Mapping a shared domain to an arbitrary
 * member would make getLogo('github.com') return, say, the `axios` mark.
 *
 * So collisions are resolved conservatively, and anything still ambiguous is
 * DROPPED rather than guessed. A dropped domain falls through to the next
 * provider (a correct favicon), which beats a confidently wrong brand.
 */

import { writeFile, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REGISTRY_URL = "https://thesvg.org/api/registry.json";

/** Bit order is frozen: append new variants only, never reorder. */
const VARIANTS = [
  "default", "mono", "color", "light", "dark",
  "wordmark", "wordmarkLight", "wordmarkDark", "wordmarkMono",
  "line", "icon", "horizontal", "lockup", "lockupDark", "logo",
  "16", "32", "64",
];

/**
 * Hand-curated rescues for high-traffic domains the automatic rules can't
 * disambiguate. Every entry is asserted to exist at build time, so a slug
 * renamed upstream fails the build instead of silently going missing.
 */
const DOMAIN_OVERRIDES = {
  "cloud.google.com": "google-cloud",
  "commons.wikimedia.org": "wikimedia-commons",
  "en.wikipedia.org": "wikipedia",
  "learn.microsoft.com": "microsoft",
  "huggingface.co": "hugging-face",
  "developer.apple.com": "apple",
  "apache.org": "apache",
  "about.google": "google",
};

const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/** Fold a display name to a lookup key: "01.AI (零一万物)" -> "01ai零一万物". */
const fold = (s) => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

async function loadRegistry() {
  const cache = join(ROOT, ".cache", "registry.json");
  if (process.env.LOGOKIT_OFFLINE && existsSync(cache)) {
    console.log("• using cached registry (LOGOKIT_OFFLINE)");
    return JSON.parse(await readFile(cache, "utf8"));
  }
  console.log(`• fetching ${REGISTRY_URL}`);
  const res = await fetch(REGISTRY_URL);
  if (!res.ok) throw new Error(`registry fetch failed: ${res.status}`);
  const json = await res.json();
  await mkdir(dirname(cache), { recursive: true });
  await writeFile(cache, JSON.stringify(json));
  return json;
}

function buildDomainMap(icons, slugToId) {
  const byHost = new Map();
  for (const icon of icons) {
    const h = icon.url && host(icon.url);
    if (!h) continue;
    if (!byHost.has(h)) byHost.set(h, []);
    byHost.get(h).push(icon.slug);
  }

  const map = new Map();
  const dropped = [];

  for (const [h, slugs] of byHost) {
    if (slugs.length === 1) {
      map.set(h, slugs[0]);
      continue;
    }
    // Ambiguous. Try to find the one slug that *is* the domain.
    const label = h.split(".")[0];
    const candidates = [
      slugs.filter((s) => s === label),
      slugs.filter((s) => s === h.replace(/\./g, "dot")),
      slugs.filter((s) => s === h.replace(/\./g, "-")),
      slugs.filter((s) => s === fold(h)),
    ];
    const win = candidates.find((c) => c.length === 1);
    if (win) map.set(h, win[0]);
    else dropped.push({ host: h, count: slugs.length });
  }

  // Curated rescues win over everything above.
  for (const [h, slug] of Object.entries(DOMAIN_OVERRIDES)) {
    if (!slugToId.has(slug)) {
      throw new Error(
        `DOMAIN_OVERRIDES: "${h}" -> "${slug}" but that slug no longer exists upstream. ` +
          `Fix or remove the override.`
      );
    }
    map.set(h, slug);
  }

  // A rescued domain is no longer dropped.
  return { map, dropped: dropped.filter((d) => !map.has(d.host)) };
}

function buildNameMap(icons, slugToId) {
  // Priority: exact slug > alias > title. Earlier passes are never overwritten,
  // so a brand can't be shadowed by another brand's alias.
  const map = new Map();
  const put = (key, slug) => {
    if (key && !map.has(key)) map.set(key, slug);
  };
  for (const i of icons) put(fold(i.slug), i.slug);
  for (const i of icons) for (const a of i.aliases ?? []) put(fold(a), i.slug);
  for (const i of icons) put(fold(i.title ?? ""), i.slug);
  // Drop only keys that ARE the slug verbatim — lookup() checks the slug table
  // first, so those rows are dead weight. Folded forms must stay: "huggingface"
  // is the only way to reach the slug "hugging-face" by name.
  for (const [k, v] of map) if (k === v) map.delete(k);
  return map;
}

function variantMask(variants) {
  let mask = 0;
  for (const v of variants ?? []) {
    const bit = VARIANTS.indexOf(v);
    if (bit >= 0) mask |= 1 << bit;
  }
  return mask | 1; // `default` exists for every icon in the registry
}

const main = async () => {
  const registry = await loadRegistry();
  const icons = registry.icons;
  console.log(`• ${icons.length} icons`);

  icons.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const slugToId = new Map(icons.map((i, idx) => [i.slug, idx]));

  const { map: domainMap, dropped } = buildDomainMap(icons, slugToId);
  const nameMap = buildNameMap(icons, slugToId);

  console.log(`• domains: ${domainMap.size} mapped, ${dropped.length} dropped as ambiguous`);
  console.log(`• name aliases: ${nameMap.size}`);

  // ---- resolution index (core, always bundled) ----
  const resolve = {
    v: 1,
    variants: VARIANTS,
    slugs: icons.map((i) => i.slug).join("\n"),
    // fixed-width base36 mask, 4 chars covers 18 bits (36^4 = 1_679_616)
    masks: icons.map((i) => variantMask(i.variants).toString(36).padStart(4, "0")).join(""),
    domains: [...domainMap].map(([h, s]) => `${h} ${slugToId.get(s)}`).join("\n"),
    names: [...nameMap].map(([n, s]) => `${n} ${slugToId.get(s)}`).join("\n"),
  };

  // ---- metadata (optional import: logokit/meta) ----
  const licenses = [...new Set(icons.map((i) => i.license || "Unknown"))];
  const licenseId = new Map(licenses.map((l, idx) => [l, idx]));
  const meta = {
    v: 1,
    titles: icons.map((i) => (i.title ?? "").replace(/\n/g, " ")).join("\n"),
    hexes: icons.map((i) => (i.hex || "").padStart(6, "-").slice(-6)).join(""),
    licenses,
    licenseIds: icons.map((i) => licenseId.get(i.license || "Unknown").toString(36).padStart(2, "0")).join(""),
  };

  await mkdir(join(ROOT, "src", "data"), { recursive: true });

  const banner = `// GENERATED by scripts/build-index.mjs — do not edit.\n// Source: ${REGISTRY_URL}\n// Icons: ${icons.length}\n\n`;

  // Annotate rather than `as const`: a const-asserted literal makes tsc inline
  // the entire blob into the .d.ts, doubling the published package for nothing.
  await writeFile(
    join(ROOT, "src", "data", "resolve.gen.ts"),
    banner +
      `export interface ResolveIndex {\n` +
      `  v: number;\n  variants: readonly string[];\n  slugs: string;\n` +
      `  masks: string;\n  domains: string;\n  names: string;\n}\n\n` +
      `const data: ResolveIndex = ${JSON.stringify(resolve)};\nexport default data;\n`
  );
  await writeFile(
    join(ROOT, "src", "data", "meta.gen.ts"),
    banner +
      `export interface MetaIndex {\n` +
      `  v: number;\n  titles: string;\n  hexes: string;\n` +
      `  licenses: readonly string[];\n  licenseIds: string;\n}\n\n` +
      `const data: MetaIndex = ${JSON.stringify(meta)};\nexport default data;\n`
  );

  // Transparency: ship the list of domains we deliberately refuse to guess.
  await writeFile(
    join(ROOT, "src", "data", "ambiguous-domains.json"),
    JSON.stringify(dropped.sort((a, b) => b.count - a.count), null, 2)
  );

  const { gzipSync, brotliCompressSync } = await import("node:zlib");
  const sizes = (s) => {
    const b = Buffer.from(s);
    const k = (n) => (n / 1024).toFixed(1).padStart(6) + " KB";
    return `raw ${k(b.length)} | gzip ${k(gzipSync(b).length)} | br ${k(brotliCompressSync(b).length)}`;
  };
  console.log(`\n  resolve  ${sizes(JSON.stringify(resolve))}`);
  console.log(`  meta     ${sizes(JSON.stringify(meta))}`);
  console.log(`\n  top dropped domains:`);
  for (const d of dropped.slice(0, 5)) console.log(`    ${d.host} (${d.count} candidates)`);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
