import { test } from "node:test";
import assert from "node:assert/strict";

import {
  brandCount,
  defaultProviders,
  fetchLogo,
  gstatic,
  GSTATIC_SIZES,
  logo,
  logoUrl,
  lookup,
  normalize,
  theSVG,
  THESVG_JSDELIVR,
  variantsOf,
} from "../dist/index.js";
import { meta } from "../dist/meta.js";

const slugOf = (input, opts) => logo(input, opts)?.slug ?? null;

test("index loaded", () => {
  assert.ok(brandCount() > 6000, `expected >6000 brands, got ${brandCount()}`);
});

// ---------------------------------------------------------------------------
// Domain collisions. ~500 open-source projects list github.com as their
// homepage; mapping the domain to an arbitrary member would return the wrong
// brand's mark. These are the cases most likely to regress silently.
// ---------------------------------------------------------------------------
test("shared domains resolve to the brand that owns them", () => {
  assert.equal(slugOf("github.com"), "github");
  assert.equal(slugOf("azure.microsoft.com"), "azure");
  assert.equal(slugOf("aws.amazon.com"), "aws");
  assert.equal(slugOf("adobe.com"), "adobe");
});

test("github.com never returns some other project hosted on github", () => {
  const s = slugOf("github.com");
  for (const wrong of ["axios", "zsh", "lodash", "pytorch", "vuedotjs"]) {
    assert.notEqual(s, wrong);
  }
});

test("irreducibly ambiguous domains fall through instead of guessing", () => {
  // khronos.org is cited by 6 different specs (OpenGL, Vulkan, WebGL, ...).
  // Guessing one would be wrong 5 times out of 6.
  const hit = logo("khronos.org");
  assert.equal(hit.source, "gstatic");
  assert.equal(hit.slug, undefined);
});

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------
test("accepts the four shapes a caller realistically has", () => {
  assert.equal(slugOf("stripe.com"), "stripe");
  assert.equal(slugOf("https://stripe.com/pricing"), "stripe");
  assert.equal(slugOf("ceo@stripe.com"), "stripe");
  assert.equal(slugOf("Stripe"), "stripe");
});

test("strips www and subdomains", () => {
  assert.equal(slugOf("www.stripe.com"), "stripe");
  assert.equal(slugOf("docs.stripe.com"), "stripe");
  assert.equal(slugOf("a.b.c.stripe.com"), "stripe");
});

test("multi-part suffixes do not over-strip into a bare TLD", () => {
  // Must not resolve via "co.uk"; either a real hit or a clean raster fallback.
  const hit = logo("some-shop.co.uk");
  assert.ok(hit === null || hit.source === "gstatic" || hit.slug !== undefined);
  assert.notEqual(hit?.slug, "co");
});

test("names fold to slugs", () => {
  assert.equal(slugOf("Hugging Face"), "hugging-face");
  assert.equal(slugOf("hugging face"), "hugging-face");
  assert.equal(slugOf("Visual Studio Code"), "visual-studio-code");
});

test("junk input is null, not a wrong answer", () => {
  assert.equal(logo(""), null);
  assert.equal(logo("   "), null);
});

// ---------------------------------------------------------------------------
// Format contract — the reason Logo carries `format` at all
// ---------------------------------------------------------------------------
test("known brand yields a real vector", () => {
  const hit = logo("stripe.com");
  assert.equal(hit.format, "svg");
  assert.equal(hit.vector, true);
  assert.equal(hit.source, "thesvg");
  assert.equal(hit.verified, true);
});

test("unknown brand yields raster, honestly labelled", () => {
  const hit = logo("some-tiny-startup-zzz999.io");
  assert.equal(hit.format, "png");
  assert.equal(hit.vector, false);
  assert.equal(hit.source, "gstatic");
  // Cannot be known without a request — must not claim otherwise.
  assert.equal(hit.verified, false);
});

test("format:'vector' refuses to fall back to a favicon", () => {
  assert.equal(logo("some-tiny-startup-zzz999.io", { format: "vector" }), null);
  assert.equal(logo("stripe.com", { format: "vector" })?.slug, "stripe");
});

test("a brand name alone cannot reach the raster tier", () => {
  // gstatic keys on domain; a name it doesn't know is a miss, not a guess.
  assert.equal(logo("Some Brand That Does Not Exist Zzz"), null);
});

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------
test("missing variant falls back to default rather than a 404 URL", () => {
  assert.ok(!variantsOf("stripe").includes("wordmark"));
  const hit = logo("stripe.com", { variant: "wordmark" });
  assert.equal(hit.variant, "default");
  assert.match(hit.url, /\/stripe\/default\.svg$/);
});

test("available variant is used", () => {
  assert.ok(variantsOf("github").includes("mono"));
  assert.match(logo("github.com", { variant: "mono" }).url, /\/github\/mono\.svg$/);
});

test("every brand has default", () => {
  for (const s of ["stripe", "github", "openai", "hugging-face"]) {
    assert.ok(variantsOf(s).includes("default"), `${s} missing default`);
  }
});

// ---------------------------------------------------------------------------
// gstatic size snapping — sizes outside the supported set answer 200 with a
// 16x16 placeholder, so they must never reach the wire.
// ---------------------------------------------------------------------------
test("unsupported sizes snap to a supported one", () => {
  for (const requested of [512, 200, 160, 192, 1, 99999]) {
    const hit = logo("some-tiny-startup-zzz999.io", { size: requested });
    assert.ok(
      GSTATIC_SIZES.includes(hit.size),
      `size ${requested} produced unsupported ${hit.size}`
    );
    assert.match(hit.url, new RegExp(`size=${hit.size}(&|$)`));
  }
});

test("supported sizes pass through untouched", () => {
  for (const s of GSTATIC_SIZES) {
    assert.equal(logo("some-tiny-startup-zzz999.io", { size: s }).size, s);
  }
});

test("domain is url-encoded into the query", () => {
  assert.match(logo("acme-zzz999.io").url, /url=https%3A%2F%2Facme-zzz999\.io/);
});

// ---------------------------------------------------------------------------
// Provider chain
// ---------------------------------------------------------------------------
test("chain order decides the winner", () => {
  const rasterFirst = logo("stripe.com", { providers: [gstatic(), theSVG()] });
  assert.equal(rasterFirst.source, "gstatic");
  const vectorFirst = logo("stripe.com", { providers: [theSVG(), gstatic()] });
  assert.equal(vectorFirst.source, "thesvg");
});

test("origin is swappable for the CDN mirror", () => {
  const hit = logo("stripe.com", { providers: [theSVG({ origin: THESVG_JSDELIVR })] });
  assert.ok(hit.url.startsWith(THESVG_JSDELIVR));
  assert.match(hit.url, /\/icons\/stripe\/default\.svg$/);
});

test("empty chain resolves nothing", () => {
  assert.equal(logo("stripe.com", { providers: [] }), null);
});

test("a custom provider slots in without touching the library", () => {
  // Simple Icons: CC0, real SVG, keyed by the same slugs.
  const simpleIcons = {
    name: "simple-icons",
    vector: true,
    resolve(query) {
      const slug = lookup(query);
      if (!slug) return null;
      return {
        url: `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`,
        format: "svg",
        vector: true,
        source: "simple-icons",
        slug,
        verified: false,
      };
    },
  };
  const hit = logo("stripe.com", { providers: [simpleIcons, gstatic()] });
  assert.equal(hit.source, "simple-icons");
  assert.match(hit.url, /simple-icons.*\/stripe\.svg$/);
});

test("defaultProviders is vector-then-raster", () => {
  assert.deepEqual(defaultProviders().map((p) => p.name), ["logokit", "thesvg", "gstatic"]);
});

// ---------------------------------------------------------------------------
// gstatic verify — the placeholder trap
// ---------------------------------------------------------------------------
test("gstatic.verify trusts status, not the presence of bytes", () => {
  const { verify } = gstatic();
  // A miss still carries a valid PNG body; only the status distinguishes it.
  assert.equal(verify(new Response(new Uint8Array([0x89, 0x50]), { status: 404 })), false);
  assert.equal(verify(new Response(new Uint8Array([0x89, 0x50]), { status: 200 })), true);
});

// ---------------------------------------------------------------------------
// Helpers & metadata
// ---------------------------------------------------------------------------
test("logoUrl is the url of logo", () => {
  assert.equal(logoUrl("stripe.com"), logo("stripe.com").url);
  assert.equal(logoUrl(""), null);
});

test("normalize classifies input", () => {
  assert.deepEqual(normalize("Stripe"), { raw: "Stripe", domain: null, name: "stripe" });
  assert.equal(normalize("stripe.com").domain, "stripe.com");
  assert.equal(normalize("a@b.com").domain, "b.com");
});

test("metadata exposes the per-mark license", () => {
  const m = meta("stripe");
  assert.equal(m.slug, "stripe");
  assert.ok(m.title.length > 0);
  assert.ok(typeof m.license === "string" && m.license.length > 0);
  assert.equal(meta("definitely-not-a-brand-xyz"), null);
});

test("hex is either 6 hex digits or null, never a partial string", () => {
  for (const s of ["stripe", "github", "openai"]) {
    const { hex } = meta(s);
    assert.ok(hex === null || /^[0-9a-fA-F]{6}$/.test(hex), `${s} -> ${hex}`);
  }
});

test("fetchLogo rejects empty input without touching the network", async () => {
  assert.equal(await fetchLogo(""), null);
});

// ---------------------------------------------------------------------------
// Stale-index degradation. The bundled index is a snapshot; upstream renames
// slugs (rarely, but it happens). Resolution still succeeds and the URL 404s.
// Nothing synchronous can detect that, so the rest of the chain rides along.
// ---------------------------------------------------------------------------
test("a vector hit carries the raster tier as fallback", () => {
  const hit = logo("stripe.com");
  assert.equal(hit.source, "thesvg");
  assert.equal(hit.fallback?.source, "gstatic");
  assert.equal(hit.fallback?.format, "png");
});

test("the last provider has no fallback", () => {
  const hit = logo("khronos.org"); // ambiguous upstream -> raster tier directly
  assert.equal(hit.source, "gstatic");
  assert.equal(hit.fallback, undefined);
});

test("fallback chains recursively through a longer chain", () => {
  const stub = (name) => ({
    name, vector: true,
    resolve: (q) => (lookup(q) ? { url: `https://${name}.test/x.svg`, format: "svg", vector: true, source: name, verified: false } : null),
  });
  const hit = logo("stripe.com", { providers: [stub("a"), stub("b"), gstatic()] });
  assert.equal(hit.source, "a");
  assert.equal(hit.fallback.source, "b");
  assert.equal(hit.fallback.fallback.source, "gstatic");
});

test("format:'vector' does not smuggle a raster in via fallback", () => {
  const hit = logo("stripe.com", { format: "vector" });
  assert.equal(hit.fallback, undefined);
});

test("a name-only query has no raster fallback to offer", () => {
  // gstatic needs a domain, so there is genuinely nothing behind theSVG here.
  const hit = logo("Hugging Face");
  assert.equal(hit.source, "thesvg");
  assert.equal(hit.fallback, undefined);
});
