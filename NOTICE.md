# Trademark and licensing notice

## The code

The logokit source, build scripts, and generated index are MIT licensed. See [LICENSE](./LICENSE).

## The logos

**logokit does not host, bundle, or modify any logo artwork.** It resolves an
identifier — a domain, an email address, or a brand name — to a URL served by a
third party. No image bytes are redistributed by this package.

All brand names, logos, and trademarks referenced through this package are the
property of their respective owners. They are referenced for identification
purposes under nominative fair use. Use of a mark does not imply affiliation
with, sponsorship by, or endorsement from its owner.

## Per-mark licenses vary — check before you redistribute

Vector artwork resolved through the `theSVG` provider comes from
[theSVG](https://thesvg.org), which records a license per mark. Those terms are
**not uniform**. The index contains marks under, among others:

| Terms | Notes |
|---|---|
| `CC0-1.0`, `MIT`, `Apache-2.0`, `Unlicense` | Permissive |
| `CC-BY-*` | Attribution required |
| `CC-BY-ND-*` | **No derivatives** — do not recolor, crop, or restyle |
| `CC-BY-NC-*` | **Non-commercial use only** |
| `Proprietary`, `Trademark`, `brand-use` | Owner's brand guidelines govern |
| `Unknown`, free-text terms | Unreviewed — treat as all rights reserved |

The license string is exposed on every result so this is checkable in code:

```ts
import { meta } from "logokit/meta";

const m = meta("stripe");
if (m?.license === "CC0-1.0") {
  // safe to redistribute
}
```

Displaying a logo to identify a company is generally fine. **Redistributing the
artwork, or modifying it, is a different question** and depends on the terms
above. If your use goes beyond identification, verify the specific mark's terms
with its owner.

## Google favicon endpoint

The `gstatic` provider builds URLs for a public Google endpoint. It is not
documented as a supported public API, offers no stability or availability
guarantee, and may change or rate-limit without notice. Treat it as a
best-effort fallback, not infrastructure you depend on.

## Requests from brand owners

If you own a mark and want it removed or corrected, the artwork and registry are
maintained upstream at [theSVG](https://github.com/glincker/thesvg) — requests
are best directed there, since this package only points at it. Issues about
*resolution* behaviour (a domain mapping to the wrong brand) belong on
[logokit](https://github.com/clawnify/logokit/issues).
