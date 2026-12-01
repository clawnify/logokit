import { test } from "node:test";
import assert from "node:assert/strict";

import { curated, fetchLogo, logo, theSVG } from "../dist/index.js";

test("whatsapp solid comes from logokit, as an inline SVG", () => {
  const hit = logo("whatsapp", { variant: "solid", format: "vector" });
  assert.equal(hit.source, "logokit");
  assert.equal(hit.variant, "solid");
  assert.ok(hit.url.startsWith("data:image/svg+xml,"));
  const svg = decodeURIComponent(hit.url.slice("data:image/svg+xml,".length));
  assert.match(svg, /fill="#25d366"/);
  assert.match(svg, /fill="#fff"/);
  // theSVG's mark is the next choice if the inline one cannot be used.
  assert.equal(hit.fallback?.source, "thesvg");
});

test("whatsapp.com resolves to the same solid mark", () => {
  assert.equal(logo("whatsapp.com", { variant: "solid" })?.source, "logokit");
});

test("curated never answers a variant it does not ship", () => {
  assert.equal(logo("whatsapp", { variant: "default" })?.source, "thesvg");
  assert.equal(logo("whatsapp", { variant: "dark" })?.source, "thesvg");
  // A brand with no curated mark falls through to theSVG's default.
  assert.equal(logo("slack", { variant: "solid" })?.source, "thesvg");
});

test("a custom chain can put curated in front of its own theSVG origin", () => {
  const hit = logo("whatsapp", { variant: "solid", providers: [curated(), theSVG({ origin: "/logos" })] });
  assert.equal(hit.source, "logokit");
  assert.equal(hit.fallback?.url, "/logos/icons/whatsapp/default.svg");
});

test("fetchLogo reads the inline mark without the network", async () => {
  const hit = await fetchLogo("whatsapp", { variant: "solid" });
  assert.equal(hit?.source, "logokit");
});
