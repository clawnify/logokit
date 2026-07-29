/**
 * Live integration tests. These hit the real endpoints.
 *
 *   npm run test:live
 *
 * Skipped unless LOGOKIT_LIVE=1 so CI and offline installs stay green, but they
 * are the tests that matter: everything else only proves the index is
 * self-consistent. This proves it matches what the servers actually serve.
 */
import { test, skip } from "node:test";
import assert from "node:assert/strict";

import { allSlugs, fetchLogo, logo, variantsOf } from "../dist/index.js";

const LIVE = process.env.LOGOKIT_LIVE === "1";
const maybe = (name, fn) => (LIVE ? test(name, fn) : skip(name));

const head = async (url) => {
  // Some CDNs treat HEAD differently; GET matches what a browser does.
  const res = await fetch(url);
  await res.arrayBuffer().catch(() => {});
  return { status: res.status, type: res.headers.get("content-type") ?? "" };
};

/** Deterministic spread across the alphabet, no RNG so failures reproduce. */
function sample(n) {
  const slugs = allSlugs();
  const step = Math.floor(slugs.length / n);
  return Array.from({ length: n }, (_, i) => slugs[i * step]);
}

maybe("generated theSVG URLs actually resolve", async () => {
  const slugs = sample(25);
  const failures = [];
  await Promise.all(
    slugs.map(async (slug) => {
      const url = `https://thesvg.org/icons/${slug}/default.svg`;
      const { status, type } = await head(url);
      if (status !== 200 || !type.includes("svg")) {
        failures.push(`${slug}: ${status} ${type}`);
      }
    })
  );
  assert.deepEqual(failures, [], `broken default URLs:\n${failures.join("\n")}`);
});

maybe("the variant bitmask predicts what the server serves", async () => {
  // The index claims which variants exist. If the mask is decoded wrong, or the
  // bit order drifted, this is where it shows up.
  const failures = [];
  for (const slug of sample(12)) {
    for (const variant of ["default", "mono", "wordmark", "light"]) {
      const claimed = variantsOf(slug).includes(variant);
      const { status } = await head(`https://thesvg.org/icons/${slug}/${variant}.svg`);
      const actual = status === 200;
      if (claimed !== actual) {
        failures.push(`${slug}/${variant}: index says ${claimed}, server says ${actual}`);
      }
    }
  }
  assert.deepEqual(failures, [], `index disagrees with server:\n${failures.join("\n")}`);
});

maybe("well-known brands resolve to a live vector", async () => {
  const brands = [
    "stripe.com", "github.com", "openai.com", "figma.com",
    "notion.so", "linear.app", "vercel.com", "cloudflare.com",
  ];
  const failures = [];
  for (const brand of brands) {
    const hit = logo(brand);
    if (hit?.format !== "svg") {
      failures.push(`${brand}: got ${hit?.format ?? "null"} from ${hit?.source ?? "-"}`);
      continue;
    }
    const { status } = await head(hit.url);
    if (status !== 200) failures.push(`${brand}: ${hit.url} -> ${status}`);
  }
  assert.deepEqual(failures, [], failures.join("\n"));
});

maybe("gstatic fallback returns a real favicon for a live domain", async () => {
  const hit = logo("khronos.org"); // deliberately ambiguous upstream -> raster tier
  assert.equal(hit.source, "gstatic");
  const { status, type } = await head(hit.url);
  assert.equal(status, 200);
  assert.match(type, /image\/png/);
});

maybe("fetchLogo returns decoded markup for a vector", async () => {
  const hit = await fetchLogo("stripe.com");
  assert.equal(hit.format, "svg");
  assert.equal(hit.verified, true);
  assert.match(hit.svg, /^<svg[\s>]/);
  assert.ok(hit.body.byteLength > 0);
});

maybe("fetchLogo rejects the gstatic placeholder instead of returning a globe", async () => {
  // This domain has no favicon; gstatic answers 404 with a valid grey-globe PNG.
  // Returning it would look like success to any caller checking only for bytes.
  const hit = await fetchLogo("nonexistent-brand-zzz999-qqq.com");
  assert.equal(hit, null);
});

maybe("fetchLogo honours an abort signal", async () => {
  const ctrl = new AbortController();
  ctrl.abort();
  // Aborting every provider yields no result rather than throwing.
  assert.equal(await fetchLogo("stripe.com", { signal: ctrl.signal }), null);
});

maybe("the jsdelivr mirror serves the same files", async () => {
  const { THESVG_JSDELIVR, theSVG } = await import("../dist/index.js");
  const hit = logo("github.com", { providers: [theSVG({ origin: THESVG_JSDELIVR })] });
  const { status, type } = await head(hit.url);
  assert.equal(status, 200);
  assert.match(type, /svg/);
});
