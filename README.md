# @clawnify/logokit

Brand logos as **SVG**, with a raster fallback for everything else.

```bash
npm i @clawnify/logokit
```

```ts
import { logo } from "@clawnify/logokit";

logo("stripe.com");
// { url: "https://thesvg.org/icons/stripe/default.svg",
//   format: "svg", vector: true, source: "thesvg", slug: "stripe", verified: true }

logo("some-tiny-startup.io");
// { url: "https://t0.gstatic.com/faviconV2?...", 
//   format: "png", vector: false, source: "gstatic", size: 128, verified: false }
```

Zero dependencies. No API key. Resolution is offline — the brand index ships with the package, so nothing round-trips just to find out whether a logo exists.

---

## The one thing to know

**A result is not always a vector.** 6,492 brands have real SVG. Everything else falls back to a favicon service that only ever returns PNG.

So `format` is part of the contract, not decoration:

```ts
const hit = logo(input);
if (hit?.vector) {
  // safe to scale, recolor, inline
} else {
  // raster favicon — fine at small sizes, blurry if you scale it
}
```

If a raster is useless to you, say so and get `null` instead:

```ts
logo("some-tiny-startup.io", { format: "vector" }); // null
```

Libraries that paper over this hand you a 16×16 PNG and let you discover the blur in production.

---

## API

### `logo(input, options?) → Logo | null`

Synchronous. No network. This is the one you usually want.

Accepts the four shapes you realistically have on hand:

```ts
logo("stripe.com");              // domain
logo("https://stripe.com/docs"); // URL
logo("ceo@stripe.com");          // email — the company domain is in there
logo("Stripe");                  // brand name
```

Subdomains and `www.` are stripped, so `docs.stripe.com` resolves like `stripe.com`.

| Option | Default | |
|---|---|---|
| `variant` | `"default"` | `mono`, `wordmark`, `light`, `dark`, … Falls back to `default` when a brand doesn't have it, rather than handing you a URL that 404s. |
| `size` | `128` | Raster size hint. Snapped to a size the service actually renders (see below). |
| `format` | `"any"` | `"vector"` restricts the chain to SVG sources. |
| `providers` | `[theSVG(), gstatic()]` | Ordered chain; first hit wins. |

### `logoUrl(input, options?) → string | null`

Just the URL.

### `fetchLogo(input, options?) → Promise<FetchedLogo | null>`

Downloads the image and **confirms it exists**, walking the chain until a response passes that provider's own check. Adds `body: ArrayBuffer`, plus `svg: string` when the result is a vector.

```ts
const hit = await fetchLogo("stripe.com");
hit.svg; // "<svg viewBox=..."
```

Use this when you need to know before rendering — embedding in a PDF, an email, an OG image. For `<img>`, prefer `logo()` and let the browser fetch.

> Google's favicon endpoint sends no CORS headers, so `fetchLogo` reaches it from a server but not from a browser. `logo()` + `<img src>` works everywhere.

### Metadata

Imported separately so URL-only callers don't pay for it:

```ts
import { meta } from "@clawnify/logokit/meta";

meta("stripe"); // { slug, title: "Stripe", hex: "635BFF", license: "CC0-1.0" }
```

Also exported from the main entry: `variantsOf(slug)`, `hasVariant(slug, variant)`, `allSlugs()`, `brandCount()`, `lookup(query)`, `normalize(input)`.

---

## In React

Replaces the favicon helper most projects end up writing by hand:

```tsx
import { logo } from "@clawnify/logokit";
import { useState } from "react";

export function BrandMark({ domain, size = 16 }: { domain?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const hit = domain ? logo(domain, { size: size * 2 }) : null;
  if (!hit || failed) return null;

  return (
    <img
      src={hit.url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={(e) => {
        // Step down the chain before giving up — see "Staleness" below.
        if (hit.fallback) e.currentTarget.src = hit.fallback.url;
        else setFailed(true);
      }}
    />
  );
}
```

Known brands render as crisp SVG at any size; the rest degrade to a favicon.

---

## Staleness

The index is a snapshot of a registry that moves — upstream added brands on 25 separate days in the last fortnight. That's mostly harmless: a brand added after your version shipped simply isn't found, and resolution falls through to the favicon tier on its own.

The case that isn't harmless is a brand **renamed** upstream. Resolution still succeeds against the stale index, and the URL 404s. Nothing synchronous can detect that — `logo()` does no I/O by design.

So every result carries the rest of the chain:

```ts
const hit = logo("stripe.com");
hit.url;             // theSVG vector
hit.fallback.url;    // the favicon, if the vector is dead
```

Wire `fallback` into `onError` and a stale entry degrades to a favicon instead of to a blank space. `fetchLogo()` already handles this itself — it verifies each provider and walks past any that fails.

`fallback` is absent when nothing else can serve the query: with `format: "vector"` (raster is excluded on purpose), or for a brand-name query, since the favicon tier needs a domain.

Upgrading the package refreshes the index. `npm run build:index` regenerates it against the live registry if you'd rather not wait for a release.

---

## CLI

```bash
$ npx @clawnify/logokit stripe.com
https://thesvg.org/icons/stripe/default.svg
svg · thesvg · license: CC0-1.0

$ npx @clawnify/logokit "Hugging Face" --vector
$ npx @clawnify/logokit github.com --variant mono --json
```

Exits `1` when nothing is found, so it composes in scripts.

---

## Providers

A provider is a plain object, and the chain is an ordered array. Adding a source is a local change — there's no registry to register with.

```ts
import { logo, lookup, gstatic } from "@clawnify/logokit";

// Simple Icons — CC0, keyed by the same slugs
const simpleIcons = {
  name: "simple-icons",
  vector: true,
  resolve(query) {
    const slug = lookup(query);
    if (!slug) return null;
    return {
      url: `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`,
      format: "svg", vector: true, source: "simple-icons", slug, verified: false,
    };
  },
};

logo("stripe.com", { providers: [simpleIcons, gstatic()] });
```

Add an optional `verify(response) → boolean` to reject responses that look successful but aren't — see below for why that exists.

### Built in

| Provider | Coverage | Format | Key |
|---|---|---|---|
| `curated()` | variants logokit ships itself (`whatsapp` `solid`) | **SVG**, inline `data:` URL | none |
| `theSVG()` | 6,492 brands | **SVG** | none |
| `gstatic()` | any live domain | PNG | none |

`curated()` answers only a variant it ships, so it sits first in the default chain and everything else falls through. It exists for marks that are missing or broken upstream: theSVG's WhatsApp `default` leaves the phone unfilled, which renders black, so `logo("whatsapp", { variant: "solid" })` returns the brand's solid form, the bubble in WhatsApp green with a white phone. Pass `curated()` yourself when you build your own chain.

`theSVG({ origin })` accepts a different origin — a jsDelivr mirror is exported as `THESVG_JSDELIVR`, or point it at your own copy of the icon tree.

---

## How resolution works

The package ships a generated index (~106 KB gzipped) built from theSVG's public registry, mapping **3,547 domains** and **5,399 name forms** onto slugs. Lookups are a `Map` hit, so a miss costs nothing and never burns a request.

Two details worth knowing, both learned from the endpoints rather than their docs:

**Shared homepages are not guessed.** Roughly 500 open-source projects list `github.com` as their homepage, ~630 Azure product marks list `azure.microsoft.com`. Mapping a shared domain to an arbitrary member would make `logo("github.com")` return, say, the `axios` mark. The build resolves a collision only when exactly one candidate *is* the domain; **71 domains that stay ambiguous are dropped** and fall through to the favicon tier. A correct favicon beats a confidently wrong brand. Every dropped domain is listed in [`src/data/ambiguous-domains.json`](./src/data/ambiguous-domains.json) so the omissions are auditable rather than mysterious.

**Two failure modes that look like success.** Google's favicon endpoint answers a miss with `404` *and* a valid PNG body — a generic grey globe. Code that checks "did bytes arrive?" renders the globe and reports success, so `gstatic`'s `verify` gates on status instead. Separately, sizes outside `16, 24, 32, 48, 64, 96, 128, 256` return `200` with a silent 16×16 image, so requested sizes are snapped before they reach the wire.

---

## Weight

The index is what costs something. If you bundle, it's already free to avoid:

```ts
import { gstatic, normalize } from "@clawnify/logokit"; // 636 B gzipped
import { logo } from "@clawnify/logokit";               // 109 KB gzipped
```

Tree-shaking drops the index when nothing references it. Node and Workers don't
tree-shake, though — they evaluate the whole module graph on import, so the main
entry costs a few ms and ~1.4 MB of heap per cold start whether or not you ever
resolve a brand.

If favicons are genuinely all you want, take the raster-only entry:

```ts
import { logo } from "@clawnify/logokit/gstatic";

logo("stripe.com"); // { format: "png", source: "gstatic", verified: false }
```

Same favicon tier, same size-snapping, same `fetchLogo` status check — it just
never loads the index (~186 KB heap instead of ~1.4 MB). It resolves domains
only; brand names need the index by definition.

Prefer the main entry unless you've measured and care. Vectors where they exist
are the reason this library exists.

---

## Licensing

The code is **MIT**.

**The logos are not.** They are trademarks of their respective owners, included for identification under nominative fair use. Upstream records a per-mark license, and it varies a lot — `CC0-1.0`, `MIT`, `Apache-2.0`, but also `CC-BY-ND` (no derivatives), `Proprietary`, non-commercial terms, and `Unknown`.

That field is exposed so you can act on it:

```ts
import { meta } from "@clawnify/logokit/meta";
meta("stripe").license; // "CC0-1.0"
```

If you redistribute marks, or modify them, check that value first. See [NOTICE.md](./NOTICE.md).

---

## Credits

Vector artwork and the brand registry come from [**theSVG**](https://thesvg.org) ([glincker/thesvg](https://github.com/glincker/thesvg)). This package adds resolution, the fallback chain, and the provider interface. It does not host theSVG's artwork; the few marks `curated()` ships are built from theSVG's paths and say so in `src/providers/curated.ts`.

Refresh the bundled index against the current registry with:

```bash
npm run build:index
```

## License

MIT © logokit contributors
