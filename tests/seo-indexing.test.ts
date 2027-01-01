import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveSiteUrl, siteConfig } from "@/lib/site";
import robots from "@/app/robots";
import { routing } from "@/i18n/routing";
import {
  INDEXABLE_ROBOTS,
  buildLocalizedMetadata,
  buildMetadata,
  stripBrandSuffix,
  verificationFromEnv,
} from "@/lib/seo";
import { STATIC_SITEMAP_PATHS, buildLocalizedSitemapEntries } from "@/lib/seo/sitemap";
import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  buildIndexNowPayload,
  buildIndexNowUrls,
  isIndexNowEligibleOrigin,
  submitIndexNowUrls,
} from "@/lib/seo/indexnow";
import {
  articleJsonLd,
  jobPostingJsonLd,
  organizationJsonLd,
  organizationOverridesFromSettings,
  personJsonLd,
  plainTextDescription,
  reportJsonLd,
} from "@/lib/seo/json-ld";

const PUBLIC_ORIGIN = "https://www.surepathattorneys.ng";

test("resolveSiteUrl normalizes origins and falls back predictably", () => {
  assert.equal(
    resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://www.surepathattorneys.ng/" }),
    PUBLIC_ORIGIN,
  );
  assert.equal(
    resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://www.surepathattorneys.ng/some/path?q=1" }),
    PUBLIC_ORIGIN,
  );
  assert.equal(
    resolveSiteUrl({
      NEXT_PUBLIC_SITE_URL: "",
      VERCEL_PROJECT_PRODUCTION_URL: "www.surepathattorneys.ng",
      VERCEL_URL: "preview-123.vercel.app",
    }),
    PUBLIC_ORIGIN,
  );
  assert.equal(
    resolveSiteUrl({
      NEXT_PUBLIC_SITE_URL: "not a url",
      VERCEL_URL: "preview-123.vercel.app",
    }),
    "https://preview-123.vercel.app",
  );
  assert.equal(resolveSiteUrl({}), "https://surepathattorneys.example");
});

test("robots.txt blocks only admin and points at canonical sitemap", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
  const all = rules[0] as {
    userAgent?: string | string[];
    allow?: string | string[];
    disallow?: string | string[];
  };
  assert.equal(all.userAgent, "*");
  assert.equal(all.allow, "/");
  const disallowed = Array.isArray(all.disallow)
    ? all.disallow
    : all.disallow
      ? [all.disallow]
      : [];
  assert.deepEqual(disallowed, ["/admin", "/admin/", "/api/admin"]);
  assert.ok(!disallowed.some((rule) => rule.includes("search") || rule.includes("newsletter")));
  assert.equal(result.sitemap, `${siteConfig.url}/sitemap.xml`);
});

test("i18n routing disables conflicting HTTP Link alternates and keeps always prefix", () => {
  assert.equal(routing.alternateLinks, false);
  assert.equal(routing.localePrefix, "always");
});

test("stripBrandSuffix prevents doubled firm name in titles", () => {
  assert.equal(stripBrandSuffix(`About — ${siteConfig.legalName}`), "About");
  assert.equal(stripBrandSuffix(`Insights - ${siteConfig.name}`), "Insights");
  assert.equal(stripBrandSuffix(siteConfig.name), siteConfig.name);

  const meta = buildMetadata({ title: `About — ${siteConfig.legalName}`, path: "/about" });
  assert.equal(meta.title, "About");
  assert.equal(meta.openGraph?.title, `About | ${siteConfig.name}`);
});

test("buildLocalizedMetadata emits canonical, full hreflang, OG locale and robots directives", () => {
  const meta = buildLocalizedMetadata({
    locale: "zh",
    title: "Insights",
    path: "/insights",
  });
  assert.equal(meta.alternates?.canonical, `${siteConfig.url}/zh/insights`);
  assert.deepEqual(meta.alternates?.languages, {
    en: `${siteConfig.url}/en/insights`,
    zh: `${siteConfig.url}/zh/insights`,
    fr: `${siteConfig.url}/fr/insights`,
    "x-default": `${siteConfig.url}/en/insights`,
  });
  assert.equal(meta.openGraph?.locale, "zh_CN");
  assert.equal(meta.openGraph?.url, `${siteConfig.url}/zh/insights`);
  assert.deepEqual(meta.robots, INDEXABLE_ROBOTS);

  const root = buildLocalizedMetadata({ locale: "fr", path: "/" });
  assert.equal(root.alternates?.canonical, `${siteConfig.url}/fr`);
  const rootLangs = root.alternates?.languages as Record<string, string>;
  assert.equal(rootLangs["x-default"], `${siteConfig.url}/en`);

  const ogImages = meta.openGraph?.images;
  const firstImage = Array.isArray(ogImages) ? ogImages[0] : ogImages;
  assert.ok(firstImage && typeof firstImage === "object" && "url" in firstImage);
  assert.equal(String((firstImage as { url: string | URL }).url).endsWith("/logo.png"), true);

  const noindex = buildLocalizedMetadata({ locale: "en", path: "/search", noindex: true });
  assert.equal((noindex.robots as { index: boolean }).index, false);
  assert.equal((noindex.robots as { follow: boolean }).follow, true);
});

test("buildMetadata handles custom OG images, icons and noindex", () => {
  const meta = buildMetadata({ ogImage: "/api/storage/public?id=abc", noindex: true });
  assert.deepEqual(meta.icons, {
    icon: [{ url: "/logo.png", type: "image/png", sizes: "1254x1254" }],
    apple: [{ url: "/logo.png", sizes: "1254x1254" }],
  });
  assert.equal((meta.twitter as { card?: string }).card, "summary_large_image");
  assert.equal((meta.robots as { index: boolean }).index, false);
});

test("verificationFromEnv emits only configured ownership tokens", () => {
  assert.equal(verificationFromEnv({}), undefined);
  assert.equal(verificationFromEnv({ GOOGLE_SITE_VERIFICATION: "   " }), undefined);
  assert.deepEqual(
    verificationFromEnv({
      GOOGLE_SITE_VERIFICATION: "google-token",
      BING_SITE_VERIFICATION: "bing-token",
      BAIDU_SITE_VERIFICATION: "baidu-token",
      YANDEX_SITE_VERIFICATION: "yandex-token",
    }),
    {
      google: "google-token",
      yandex: "yandex-token",
      other: {
        "msvalidate.01": "bing-token",
        "baidu-site-verification": "baidu-token",
      },
    },
  );
});

test("STATIC_SITEMAP_PATHS contains only real, indexable public pages", () => {
  const paths = STATIC_SITEMAP_PATHS.map((item) => item.path);
  assert.deepEqual(paths, [
    "/",
    "/practice-areas",
    "/insights",
    "/about",
    "/our-people",
    "/reports",
    "/reports/archive",
    "/contact",
    "/careers",
  ]);
  for (const forbidden of [
    "/pro-bono",
    "/media",
    "/search",
    "/reports/current",
    "/legal/privacy",
    "/newsletter/confirm",
  ]) {
    assert.ok(!paths.includes(forbidden));
  }
});

test("buildLocalizedSitemapEntries emits per-locale URLs, hreflang alternates and truthful dates", () => {
  const updated = new Date("2026-05-10T12:00:00.000Z");
  const entries = buildLocalizedSitemapEntries(
    [
      { path: "/", priority: 1 },
      { path: "/insights/post", lastModified: updated, images: ["/uploads/cover.jpg", "/uploads/cover.jpg", null] },
    ],
    { origin: `${PUBLIC_ORIGIN}/` },
  );

  assert.equal(entries.length, 6);
  assert.deepEqual(
    entries.map((entry) => entry.url),
    [
      `${PUBLIC_ORIGIN}/en`,
      `${PUBLIC_ORIGIN}/zh`,
      `${PUBLIC_ORIGIN}/fr`,
      `${PUBLIC_ORIGIN}/en/insights/post`,
      `${PUBLIC_ORIGIN}/zh/insights/post`,
      `${PUBLIC_ORIGIN}/fr/insights/post`,
    ],
  );

  for (const entry of entries.slice(0, 3)) {
    assert.equal(entry.lastModified, undefined, "static undated routes must not invent lastModified");
    assert.deepEqual(entry.alternates.languages, {
      en: `${PUBLIC_ORIGIN}/en`,
      zh: `${PUBLIC_ORIGIN}/zh`,
      fr: `${PUBLIC_ORIGIN}/fr`,
      "x-default": `${PUBLIC_ORIGIN}/en`,
    });
  }

  for (const entry of entries.slice(3)) {
    assert.equal(entry.lastModified, updated);
    assert.deepEqual(entry.images, [`${PUBLIC_ORIGIN}/uploads/cover.jpg`]);
    assert.equal(entry.alternates.languages["x-default"], `${PUBLIC_ORIGIN}/en/insights/post`);
  }
});

test("JSON-LD builders emit locale-prefixed URLs, publisher logo and complete job locations", () => {
  const article = articleJsonLd(
    "my-post",
    { title: "My Post", authorName: "Author", datePublished: "2026-01-01", dateModified: "2026-01-05" },
    "zh",
  ) as Record<string, unknown>;
  assert.equal(article.mainEntityOfPage, `${siteConfig.url}/zh/insights/my-post`);
  assert.equal(article.inLanguage, "zh");
  assert.equal(article.dateModified, "2026-01-05");
  const publisher = article.publisher as { logo: { url: string } };
  assert.ok(publisher.logo.url.endsWith("/logo.png"));

  const report = reportJsonLd("r1", { title: "R", authorName: "A" }, "fr") as Record<string, unknown>;
  assert.equal(report.mainEntityOfPage, `${siteConfig.url}/fr/reports/r1`);
  assert.equal(report.inLanguage, "fr");

  const noLocaleArticle = articleJsonLd("my-post", { title: "My Post", authorName: "A" }) as Record<string, unknown>;
  assert.equal(noLocaleArticle.mainEntityOfPage, `${siteConfig.url}/insights/my-post`);

  const job = jobPostingJsonLd(
    "associate",
    {
      title: "Associate",
      description: plainTextDescription("## Role\n\n**Draft** [contracts](https://example.com).\n- Litigation"),
      employmentType: "CONTRACT",
      identifiers: { department: "Disputes", location: "Abuja, Nigeria" },
    },
    "zh",
  ) as Record<string, unknown>;
  assert.equal(job.url, `${siteConfig.url}/zh/careers/associate`);
  assert.equal(job.employmentType, "CONTRACT");
  const location = job.jobLocation as { name: string; address: { addressLocality: string; addressCountry: string } };
  assert.equal(location.name, "Abuja, Nigeria");
  assert.equal(location.address.addressLocality, "Abuja");
  assert.equal(location.address.addressCountry, "NG");
  assert.equal(String(job.description).includes("http"), false);
  assert.ok(String(job.description).includes("Draft contracts"));

  const person = personJsonLd("ada", { name: "Ada" }, "fr") as Record<string, unknown>;
  assert.equal(person.url, `${siteConfig.url}/fr/our-people/ada`);
});

test("organizationJsonLd uses settings and omits placeholder .example emails", () => {
  const defaultOrg = organizationJsonLd();
  assert.equal(typeof defaultOrg.name, "string");
  assert.equal(defaultOrg.url, siteConfig.url);
  assert.equal(defaultOrg.logo, `${siteConfig.url}/logo.png`);

  const org = organizationJsonLd(
    organizationOverridesFromSettings({
      name: siteConfig.name,
      legalName: siteConfig.legalName,
      description: "Firm",
      logo: { src: "/logo.png" },
      contact: {
        email: "info@surepathattorneys.ng",
        phones: ["+2348000000000"],
        address: { line1: "12 Example Street", line2: "", line3: "Abuja" },
      },
      social: {
        linkedin: { url: "https://www.linkedin.com/company/surepath", confirmed: true },
        x: { url: "https://x.com/unconfirmed", confirmed: false },
      },
    }),
  );
  assert.equal(org.email, "info@surepathattorneys.ng");
  assert.deepEqual(org.telephone, ["+2348000000000"]);
  assert.deepEqual(org.address, {
    "@type": "PostalAddress",
    streetAddress: "12 Example Street",
    addressLocality: "Abuja",
    addressCountry: "NG",
  });
  assert.deepEqual(org.sameAs, ["https://www.linkedin.com/company/surepath"]);

  const placeholder = organizationJsonLd({ email: "hello@surepathattorneys.example" });
  assert.equal("email" in placeholder, false);
});

test("IndexNow eligibility, payload shape and public key file consistency", () => {
  assert.equal(isIndexNowEligibleOrigin("http://localhost:3000"), false);
  assert.equal(isIndexNowEligibleOrigin("http://127.0.0.1:3000"), false);
  assert.equal(isIndexNowEligibleOrigin("https://surepathattorneys.example"), false);
  assert.equal(isIndexNowEligibleOrigin("https://foo.test"), false);
  assert.equal(isIndexNowEligibleOrigin("not-a-url"), false);
  assert.equal(isIndexNowEligibleOrigin(PUBLIC_ORIGIN), true);

  const urls = buildIndexNowUrls(["/insights/a", "/insights/a/", "/"], PUBLIC_ORIGIN);
  assert.deepEqual(urls, [
    `${PUBLIC_ORIGIN}/en/insights/a`,
    `${PUBLIC_ORIGIN}/zh/insights/a`,
    `${PUBLIC_ORIGIN}/fr/insights/a`,
    `${PUBLIC_ORIGIN}/en`,
    `${PUBLIC_ORIGIN}/zh`,
    `${PUBLIC_ORIGIN}/fr`,
  ]);

  const payload = buildIndexNowPayload(urls, PUBLIC_ORIGIN);
  assert.equal(payload.host, "www.surepathattorneys.ng");
  assert.equal(payload.key, INDEXNOW_KEY);
  assert.equal(payload.keyLocation, `${PUBLIC_ORIGIN}/${INDEXNOW_KEY}.txt`);
  assert.deepEqual(payload.urlList, urls);

  const keyFile = readFileSync(join(process.cwd(), "public", `${INDEXNOW_KEY}.txt`), "utf8");
  assert.equal(keyFile.trim(), INDEXNOW_KEY);
  assert.match(INDEXNOW_KEY, /^[a-f0-9]{32}$/);
});

test("submitIndexNowUrls skips non-public origins and never throws on failures", async () => {
  const calls: { url: unknown; init?: RequestInit }[] = [];
  const fetchMock = (async (url: unknown, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    const skipped = await submitIndexNowUrls([`${siteConfig.url}/en/insights/a`], {
      origin: siteConfig.url.includes(".example") ? siteConfig.url : "http://localhost:3000",
      fetchImpl: fetchMock,
    });
    assert.equal(skipped.skipped, true);
    assert.equal(calls.length, 0);

    const offOriginOnly = await submitIndexNowUrls(["https://evil.example/en/a"], {
      origin: PUBLIC_ORIGIN,
      fetchImpl: fetchMock,
    });
    assert.equal(offOriginOnly.skipped, true);
    assert.equal(calls.length, 0);

    const ok = await submitIndexNowUrls(
      [
        `${PUBLIC_ORIGIN}/en/insights/a`,
        `${PUBLIC_ORIGIN}/en/insights/a`,
        "https://other-domain.example/en/insights/a",
      ],
      { origin: PUBLIC_ORIGIN, fetchImpl: fetchMock },
    );
    assert.deepEqual(ok, { submitted: 1, batches: 1, skipped: false });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, INDEXNOW_ENDPOINT);
    const sent = JSON.parse(String(calls[0].init?.body)) as { urlList: string[]; keyLocation: string };
    assert.deepEqual(sent.urlList, [`${PUBLIC_ORIGIN}/en/insights/a`]);
    assert.equal(sent.keyLocation, `${PUBLIC_ORIGIN}/${INDEXNOW_KEY}.txt`);

    const failingFetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    const failed = await submitIndexNowUrls([`${PUBLIC_ORIGIN}/en`], {
      origin: PUBLIC_ORIGIN,
      fetchImpl: failingFetch,
    });
    assert.deepEqual(failed, { submitted: 0, batches: 0, skipped: false });

    const status500 = (async () => new Response("err", { status: 500 })) as typeof fetch;
    const non2xx = await submitIndexNowUrls([`${PUBLIC_ORIGIN}/en`], {
      origin: PUBLIC_ORIGIN,
      fetchImpl: status500,
    });
    assert.deepEqual(non2xx, { submitted: 0, batches: 1, skipped: false });
  } finally {
    console.warn = originalWarn;
  }
});
