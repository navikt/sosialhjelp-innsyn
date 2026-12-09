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
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/klage/vedtak-1/utkast`, utkast(), "post");
    await msw.mockEndpoint(
        `/api/v1/innsyn/${id}/klage/${klageId}/begrunnelse/oppdater`,
        "2025-11-21T10:00:00Z",
        "post"
    );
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

test("creating a draft opens the form and autosaves the text", async ({ page }) => {
    await openForm(page);

    const saveRequest = page.waitForRequest(
        (req) => req.method() === "POST" && req.url().includes(`/klage/${klageId}/begrunnelse/oppdater`)
    );
    await page.getByRole("textbox", { name: begrunnelseLabel }).fill("Min begrunnelse");

    expect((await saveRequest).postDataJSON()).toMatchObject({
        klageId,
        vedtakId: "vedtak-1",
        tekst: "Min begrunnelse",
    });
});

test("an existing draft is resumed with the saved text", async ({ page, request, baseURL }) => {
    const msw = createMswHelper(request, baseURL!);
    await msw.mockEndpoint(`/api/v1/innsyn/${id}/klage/vedtak-1/utkast`, utkast("Lagret begrunnelse"), "post");

    await page.goto(soknadUrl);
    await page.getByRole("link", { name: "Klag på vedtaket" }).click();

    await expect(page).toHaveURL(new RegExp(`${klageUrl}$`));
    await expect(page.getByRole("textbox", { name: begrunnelseLabel })).toHaveValue("Lagret begrunnelse");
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
