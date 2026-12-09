import { expect, test } from "@playwright/test";

import { createMswHelper } from "../helpers/msw-helpers";
import { SakResponse } from "../../src/generated/model";

test.beforeEach(async ({ request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    await msw.mockEmptyState();
    await msw.mockEndpoint("/api/v1/innsyn/tilgang", { harTilgang: true, fornavn: "whatever" });
});

test.afterEach(async ({ request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    await msw.reset();
});

test("uses the decorator language cookie without adding it to the URL", async ({ page, baseURL }) => {
    await page.context().addCookies([
        {
            name: "decorator-language",
            value: "en",
            url: baseURL,
        },
    ]);

    await page.goto("/sosialhjelp/innsyn");

    await expect(page).toHaveURL(/\/sosialhjelp\/innsyn\/?$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { name: "Financial assistance" })).toBeVisible();
});

test("redirects old locale-prefixed bookmarks without using their locale", async ({ page, baseURL }) => {
    await page.context().addCookies([
        {
            name: "decorator-language",
            value: "nb",
            url: baseURL,
        },
    ]);

    await page.goto("/sosialhjelp/innsyn/en/soknad/test-id?from=bookmark");

    await expect(page).toHaveURL(/\/soknad\/test-id\?from=bookmark$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "nb");
});

test("shows the root not-found page for an unknown path", async ({ page }) => {
    await page.goto("/sosialhjelp/innsyn/ukjent-side");

    await expect(page.getByRole("heading", { name: "Fant ikke siden" })).toBeVisible();
});

test("keeps complaint text when changing language", async ({ page, request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    const mockSakData: SakResponse = {
        tittel: "Søknad om økonomisk sosialhjelp",
        vedtaksdato: "2025-11-20",
        vedtaksBrev: { id: "vedtak-pdf-ref", url: "/vedtak.pdf" },
        navEnhetNavn: "NAV Oslo",
    };
    await msw.mockEndpoint("/api/v1/innsyn/test-id-1/sak/vedtak-1", mockSakData);
    await msw.mockEndpoint(
        "/api/v1/innsyn/test-id-1/klage/vedtak-1/utkast",
        {
            klageId: "klage-1",
            vedtakId: "vedtak-1",
            opprettet: "2025-11-21T10:00:00Z",
            sistOppdatert: "2025-11-21T10:00:00Z",
            begrunnelse: "",
            opplastedeVedlegg: [],
        },
        "post"
    );
    await msw.mockEndpoint(
        "/api/v1/innsyn/test-id-1/klage/klage-1/begrunnelse/oppdater",
        "2025-11-21T10:00:00Z",
        "post"
    );
    await page.context().addCookies([
        {
            name: "decorator-language",
            value: "nb",
            url: baseURL,
        },
    ]);

    await page.goto("/sosialhjelp/innsyn/klage/opprett/test-id-1/vedtak-1");
    const textarea = page.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" });
    await textarea.fill("Jeg er uenig i vedtaket.");
    await page.context().addCookies([
        {
            name: "decorator-language",
            value: "en",
            url: baseURL,
        },
    ]);
    await page.evaluate(() => {
        window.postMessage(
            {
                source: "decorator",
                event: "languageSelect",
                payload: { locale: "en", handleInApp: true },
            },
            window.location.origin
        );
    });

    await expect(page).toHaveURL(/\/klage\/opprett\/test-id-1\/vedtak-1$/);
    await expect(page.getByRole("textbox", { name: "Why do you disagree with the decision?" })).toHaveValue(
        "Jeg er uenig i vedtaket."
    );
});
