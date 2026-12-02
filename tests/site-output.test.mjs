import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const outputDirectory = path.resolve("dist");
const pages = [
  ["index.html", "home"],
  ["about.html", "about"],
  ["products.html", "products"],
  ["product-detail.html", "product-detail"],
  ["research.html", "research"],
  ["research-detail.html", "research-detail"],
  ["news.html", "news"],
  ["news-detail.html", "news-detail"],
  ["contact.html", "contact"],
];

test("static build contains all expected pages and shared layout", async () => {
  for (const [filename, page] of pages) {
    const html = await readFile(path.join(outputDirectory, filename), "utf8");
    assert.match(html, new RegExp(`<body[^>]*data-page="${page}"`), `${filename} should identify its page`);
    assert.match(html, /<title>[^<]+<\/title>/, `${filename} should have a title`);
    assert.match(html, /<meta name="description"/, `${filename} should have a meta description`);
    assert.match(html, /<header class="site-header"/, `${filename} should include the shared header`);
    assert.match(html, /<footer class="site-footer"/, `${filename} should include the shared footer`);
  }
});

test("built pages reference assets that exist in the output", async () => {
  for (const [filename] of pages) {
    const html = await readFile(path.join(outputDirectory, filename), "utf8");
    const references = [...html.matchAll(/(?:src|href)="(\/(?:assets|_astro)\/[^"?#]+)"/g)];
    assert.ok(references.length > 0, `${filename} should reference generated or public assets`);
    for (const [, reference] of references) {
      await access(path.join(outputDirectory, reference.slice(1)));
    }
  }
});
