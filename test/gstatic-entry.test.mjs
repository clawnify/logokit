import { test } from "node:test";
import assert from "node:assert/strict";

import { GSTATIC_SIZES, logo, logoUrl } from "../dist/gstatic.js";

test("resolves a domain to a favicon", () => {
  const hit = logo("stripe.com");
  assert.equal(hit.format, "png");
  assert.equal(hit.vector, false);
  assert.equal(hit.source, "gstatic");
  assert.equal(hit.verified, false);
});

test("accepts the same input shapes", () => {
  for (const input of ["stripe.com", "https://stripe.com/x", "ceo@stripe.com", "www.stripe.com"]) {
    assert.match(logo(input).url, /url=https%3A%2F%2F(www\.)?stripe\.com/);
  }
});

test("a bare brand name has no raster path", () => {
  // gstatic keys on domain; guessing "Stripe" -> stripe.com would be a guess.
  assert.equal(logo("Stripe"), null);
  assert.equal(logo(""), null);
});

test("sizes snap to what the endpoint actually renders", () => {
  for (const requested of [512, 200, 160, 192, 1]) {
    const hit = logo("stripe.com", { size: requested });
    assert.ok(GSTATIC_SIZES.includes(hit.size), `${requested} -> ${hit.size}`);
  }
});

test("host shard is configurable", () => {
  assert.match(logo("stripe.com", { host: "t2" }).url, /^https:\/\/t2\.gstatic\.com\//);
});

test("logoUrl matches logo().url", () => {
  assert.equal(logoUrl("stripe.com"), logo("stripe.com").url);
  assert.equal(logoUrl("Stripe"), null);
});

test("this entry never pulls the brand index", async () => {
  // The whole point of the subpath. If someone adds an index import to the
  // gstatic module graph, this fails rather than silently regressing.
  const mod = await import("../dist/gstatic.js");
  assert.equal(mod.lookup, undefined);
  assert.equal(mod.brandCount, undefined);

  const src = await import("node:fs").then((fs) =>
    fs.promises.readFile(new URL("../dist/gstatic.js", import.meta.url), "utf8")
  );
  assert.doesNotMatch(src, /resolve\.gen|registry\.js|meta\.gen/);
});
