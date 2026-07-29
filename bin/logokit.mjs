#!/usr/bin/env node
/**
 * logokit CLI — resolve a brand to a logo URL.
 *
 * Exists so an agent (or a shell) can answer "is there a vector for this
 * brand?" on demand, without the lookup table costing anything when unused.
 *
 *   npx logokit stripe.com
 *   npx logokit "Acme Inc" --vector
 *   npx logokit github.com --variant mono --json
 */

import { logo } from "../dist/index.js";
import { meta } from "../dist/meta.js";

const argv = process.argv.slice(2);

if (!argv.length || argv.includes("-h") || argv.includes("--help")) {
  console.log(`logokit — brand logos as SVG, raster fallback for the rest

Usage
  logokit <domain|name> [options]

Options
  --variant <name>   default | mono | wordmark | light | dark | ...
  --size <px>        raster size hint (default 128)
  --vector           SVG only; exit 1 rather than fall back to a favicon
  --json             emit JSON
  -h, --help         this message

Examples
  logokit stripe.com
  logokit "Hugging Face" --vector
  logokit ceo@acme-inc.io --size 64`);
  process.exit(argv.length ? 0 : 1);
}

/** Single left-to-right pass: value flags consume the next token, the rest are boolean. */
const VALUE_FLAGS = new Set(["variant", "size"]);
const opts = {};
const positional = [];

for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (!arg.startsWith("--")) {
    positional.push(arg);
    continue;
  }
  const name = arg.slice(2);
  if (VALUE_FLAGS.has(name)) {
    const value = argv[++i];
    if (value === undefined) {
      console.error(`--${name} needs a value`);
      process.exit(2);
    }
    opts[name] = value;
  } else {
    opts[name] = true;
  }
}

const query = positional[0];
if (!query) {
  console.error("expected a domain or brand name");
  process.exit(2);
}

const has = (name) => opts[name] === true;

if (opts.size !== undefined && !Number.isFinite(Number(opts.size))) {
  console.error(`--size must be a number, got "${opts.size}"`);
  process.exit(2);
}

const result = logo(query, {
  variant: opts.variant,
  size: opts.size !== undefined ? Number(opts.size) : undefined,
  format: has("vector") ? "vector" : "any",
});

if (!result) {
  if (has("json")) console.log(JSON.stringify({ query, result: null }));
  else console.error(`no logo found for "${query}"${has("vector") ? " (--vector: no SVG available)" : ""}`);
  process.exit(1);
}

const brand = result.slug ? meta(result.slug) : null;

if (has("json")) {
  console.log(JSON.stringify({ query, ...result, title: brand?.title, hex: brand?.hex, license: brand?.license }, null, 2));
} else {
  const bits = [result.format, result.source];
  if (!result.verified) bits.push("unverified");
  if (brand?.license) bits.push(`license: ${brand.license}`);
  console.log(`${result.url}\n${bits.join(" · ")}`);
}
