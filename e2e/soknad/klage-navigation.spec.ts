import { expect, test, type Page } from "@playwright/test";
import { createMswHelper, mockSoknadEndpoints } from "../helpers/msw-helpers";

const id = "klage-navigation";
const klageId = "klage-1";
const soknadUrl = `/sosialhjelp/innsyn/soknad/${id}`;
const klageUrl = `/sosialhjelp/innsyn/klage/opprett/${id}/vedtak-1`;
const begrunnelseLabel = "Hvorfor er du uenig i vedtaket?";

const utkast = (begrunnelse = "") => ({
    klageId,
    vedtakId: "vedtak-1",
    opprettet: "2025-11-21T10:00:00Z",
    sistOppdatert: "2025-11-21T10:00:00Z",
    begrunnelse,
    opplastedeVedlegg: [],
});

test.beforeEach(async ({ request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    await msw.mockEndpoint("/api/v1/innsyn/tilgang", { harTilgang: true, fornavn: "Test User" });
    await mockSoknadEndpoints(msw, id, {
        saksStatus: [
            {
                status: "FERDIGBEHANDLET",
                tittel: "Sak",
                referanse: "sak-1",
                skalViseVedtakInfoPanel: false,
                vedtak: [
                    {
                        id: "vedtak-1",
                        utfall: "AVSLATT",
                        dato: new Date().toISOString(),
                        vedtaksFilUrl: "/vedtak.pdf",
                        kanKlage: true,
                        hasKlageUtkast: false,
                    },
                ],
            },
        ],
    });
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/sak/vedtak-1`, {
        tittel: "Søknad om økonomisk sosialhjelp",
        vedtaksdato: new Date().toISOString(),
        navEnhetNavn: "Nav Oslo",
    });
});

test.afterEach(async ({ request, baseURL }) => {
    await createMswHelper(request, baseURL!).reset();
});

async function openForm(page: Page) {
    await page.goto(soknadUrl);
    await page.getByRole("link", { name: "Klag på vedtaket" }).click();
    await expect(page).toHaveURL(new RegExp(`${klageUrl}$`));
    await expect(page.getByRole("textbox", { name: begrunnelseLabel })).toBeVisible();
}

test("opening the form does not create a draft; leaving the text field saves it", async ({ page }) => {
    const writes: unknown[] = [];
    page.on("request", (request) => {
        if (request.method() === "PUT" && request.url().endsWith("/vedtak-1/klage/utkast")) {
            writes.push(request.postDataJSON());
        }
    });
    await openForm(page);
    expect(writes).toHaveLength(0);

    const textarea = page.getByRole("textbox", { name: begrunnelseLabel });
    await textarea.fill("Min begrunnelse");
    expect(writes).toHaveLength(0);
    await textarea.press("Tab");
    await expect(page.getByText(/Sist lagret:/)).toBeVisible();
    expect(writes).toEqual([{ begrunnelse: "Min begrunnelse" }]);
});

test("an existing draft is resumed with the saved text", async ({ page, request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/vedtak-1/klage/utkast`, utkast("Lagret begrunnelse"));

    await page.goto(soknadUrl);
    await page.getByRole("link", { name: "Klag på vedtaket" }).click();

    await expect(page).toHaveURL(new RegExp(`${klageUrl}$`));
    await expect(page.getByRole("textbox", { name: begrunnelseLabel })).toHaveValue("Lagret begrunnelse");
});

test("reviews the saved draft and opens the receipt after submitting", async ({ page, request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    const draftUrl = `/api/v1/innsyn/${id}/vedtak-1/klage/utkast`;
    await msw.mockEndpoint(draftUrl, utkast("Lagret begrunnelse"));
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/klage/${klageId}/send`, {}, "post");
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/klage/${klageId}`, {
        digisosId: id,
        vedtakId: "vedtak-1",
        klageId,
        klagePdf: {
            filnavn: "klage.pdf",
            datoLagtTil: "2025-11-21T10:00:00Z",
            storrelse: 10,
            type: "pdf",
            url: "/klage.pdf",
        },
        opplastedeVedlegg: [],
        ettersendelser: [],
        timestampSendt: Date.parse("2025-11-21T10:00:00Z"),
    });
    await openForm(page);
    await page.getByRole("button", { name: "Se oppsummering" }).click();
    await expect(page).toHaveURL(new RegExp(`/klage/oppsummering/${id}/vedtak-1/${klageId}$`));
    await expect(page.getByText("Lagret begrunnelse")).toBeVisible();
    await page.getByRole("button", { name: "Send inn" }).click();
    await expect(page).toHaveURL(new RegExp(`/klage/kvittering/${id}/${klageId}$`));
});

test("going back does not warn, also when the form has text", async ({ page }) => {
    await openForm(page);
    await page.getByRole("textbox", { name: begrunnelseLabel }).fill("Min begrunnelse");
    page.on("dialog", (dialog) => {
        throw new Error(`Unexpected ${dialog.type()} dialog`);
    });
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${soknadUrl}$`));
});

test("an ineligible decision does not offer a digital appeal", async ({ page, request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    await mockSoknadEndpoints(msw, id, {
        saksStatus: [
            {
                status: "FERDIGBEHANDLET",
                tittel: "Sak",
                referanse: "sak-1",
                skalViseVedtakInfoPanel: false,
                vedtak: [
                    {
                        id: "vedtak-1",
                        utfall: "AVSLATT",
                        dato: new Date().toISOString(),
                        vedtaksFilUrl: "/vedtak.pdf",
                        kanKlage: false,
                        hasKlageUtkast: false,
                    },
                ],
            },
        ],
    });
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/klage/tilgjengelig`, { kanSendeKlage: true });
    await page.goto(soknadUrl);
    await expect(
        page.getByRole("link", { name: "Les mer om dine klagerettigheter og hvordan du klager" })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Klag på vedtaket" })).toHaveCount(0);
});
