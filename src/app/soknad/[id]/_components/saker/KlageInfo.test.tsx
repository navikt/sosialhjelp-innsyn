import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient, render, screen, waitFor } from "@test/test-utils";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../messages/nb.json";
import enMessages from "../../../../../../messages/en.json";
import nnMessages from "../../../../../../messages/nn.json";
import { server } from "../../../../../mocks/server";
import KlageInfo from "./KlageInfo";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
    useParams: () => ({ id: "soknad-1" }),
    useRouter: () => ({ push, replace: vi.fn() }),
}));
vi.mock("@i18n/navigation", () => ({
    Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const url = "*/api/v1/innsyn/soknad-1/klage/tilgjengelig";

describe("KlageInfo", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    const innsendtKlage = {
        klageId: "klage-1",
        vedtakId: "vedtak-1",
        fiksDigisosId: "soknad-1",
        timestampSendt: Date.parse("2025-01-01T23:30:00Z"),
    };

    it("shows the submission deadline based on the date the appeal was sent, in Oslo time", () => {
        vi.spyOn(Date, "now").mockReturnValue(Date.parse("2025-04-02T21:59:59Z"));
        render(
            <NextIntlClientProvider locale="nb" messages={messages} timeZone="America/Los_Angeles">
                <KlageInfo
                    vedtakId="vedtak-1"
                    vedtaksdato="2024-12-01"
                    kanKlage={false}
                    innsendtKlage={innsendtKlage}
                />
            </NextIntlClientProvider>
        );

        expect(screen.getByRole("link", { name: "Se klagen og ettersend dokumentasjon" })).toHaveAttribute(
            "href",
            "/klage/status/soknad-1/klage-1"
        );
        expect(screen.getByText("02.04.2025").tagName).toBe("B");
        expect(screen.getByText("02.04.2025").parentElement).toHaveTextContent("Du kan sende inn frem til 02.04.2025");
    });

    it.each([
        ["nn", nnMessages, "Sjå klaga og ettersend dokumentasjon", "Du kan sende inn fram til"],
        ["en", enMessages, "View your appeal and submit documentation", "You can submit until"],
    ])("shows the submission deadline in %s", (locale, translations, linkText, deadlineText) => {
        vi.spyOn(Date, "now").mockReturnValue(Date.parse("2025-03-01T12:00:00Z"));
        render(
            <NextIntlClientProvider locale={locale} messages={translations} timeZone="Europe/Oslo">
                <KlageInfo vedtakId="vedtak-1" vedtaksdato="2024-12-01" kanKlage={true} innsendtKlage={innsendtKlage} />
            </NextIntlClientProvider>
        );

        expect(screen.getByRole("link", { name: linkText })).toHaveAttribute("href", "/klage/status/soknad-1/klage-1");
        const deadline = screen.getByText(deadlineText, { exact: false });
        expect(deadline.querySelector("b")).toHaveTextContent(/2025/);
    });

    it("shows the appeal link without a deadline after midnight in Oslo", () => {
        vi.spyOn(Date, "now").mockReturnValue(Date.parse("2025-04-02T22:00:00Z"));
        render(
            <KlageInfo vedtakId="vedtak-1" vedtaksdato="2024-12-01" kanKlage={true} innsendtKlage={innsendtKlage} />
        );

        expect(screen.getByRole("link", { name: "Se klagen din" })).toHaveAttribute(
            "href",
            "/klage/status/soknad-1/klage-1"
        );
        expect(screen.queryByText("Fristen for å ettersende dokumentasjon har utløpt")).not.toBeInTheDocument();
        expect(screen.queryByText(/Du kan sende inn frem til/)).not.toBeInTheDocument();
    });

    it.each([null, undefined])(
        "shows the submission link without a date when timestampSendt is %s",
        (timestampSendt) => {
            render(
                <KlageInfo
                    vedtakId="vedtak-1"
                    vedtaksdato="2024-12-01"
                    kanKlage={true}
                    innsendtKlage={{ ...innsendtKlage, timestampSendt }}
                />
            );

            expect(screen.getByRole("link", { name: "Se klagen og ettersend dokumentasjon" })).toBeInTheDocument();
            expect(screen.queryByText(/Du kan sende inn frem til/)).not.toBeInTheDocument();
            expect(screen.queryByText("Fristen for å ettersende dokumentasjon har utløpt")).not.toBeInTheDocument();
        }
    );

    it("shows the klage link when kanSendeKlage is true", async () => {
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={new Date().toISOString()} kanKlage={true} />);
        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/vedtak-1/opprett", () =>
                HttpResponse.json({ klageId: "ny-klage" })
            )
        );
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: "Klag på vedtaket" }));
        await waitFor(() => expect(push).toHaveBeenCalledWith("/klage/opprett/soknad-1/vedtak-1/ny-klage"));
    });

    it("refetches drafts and klager when the klage already exists", async () => {
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/vedtak-1/opprett", () =>
                HttpResponse.json({ type: "klage_ikke_tilgjengelig" }, { status: 400 })
            )
        );
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={new Date().toISOString()} kanKlage={true} />);
        await userEvent.click(await screen.findByRole("button", { name: "Klag på vedtaket" }));

        await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
        expect(push).not.toHaveBeenCalled();
    });

    it("hides the klage link when kanSendeKlage is false", async () => {
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: false })));
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={new Date().toISOString()} kanKlage={true} />);
        await expect(screen.findByRole("button", { name: "Klag på vedtaket" }, { timeout: 100 })).rejects.toThrow();
    });

    it("hides the klage link when the call fails", async () => {
        server.use(http.get(url, () => HttpResponse.json({ error: "x" }, { status: 500 })));
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={new Date().toISOString()} kanKlage={true} />);
        await expect(screen.findByRole("button", { name: "Klag på vedtaket" }, { timeout: 100 })).rejects.toThrow();
    });

    it("Shows klagefrist as vedtaksdato + 4 weeks", async () => {
        vi.setSystemTime(new Date("2026-01-21T12:00:00Z"));
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={"2026-01-01"} kanKlage={true} />);
        const dato = await screen.findByText("29.01.2026");
        expect(dato.tagName).toBe("B");
        expect(dato.parentElement).toHaveTextContent("Du kan klage digitalt frem til 29.01.2026");
    });

    it.each([
        ["nb", messages, "Kontakt Nav-kontoret", "Les mer om dine klagerettigheter.", ""],
        ["nn", nnMessages, "Kontakt Nav-kontoret", "Les meir om klagerettane dine.", "/nn"],
        ["en", enMessages, "Contact your local Nav office", "Read more about your appeal rights.", "/en"],
    ])(
        "shows the expired deadline and localized links in %s",
        async (locale, translations, contact, rights, suffix) => {
            vi.setSystemTime(new Date("2026-01-29T23:00:00Z"));
            server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
            render(
                <NextIntlClientProvider locale={locale} messages={translations} timeZone="America/Los_Angeles">
                    <KlageInfo vedtakId="vedtak-1" vedtaksdato="2026-01-01" kanKlage={true} />
                </NextIntlClientProvider>
            );

            expect(await screen.findByRole("link", { name: contact })).toHaveAttribute(
                "href",
                `https://www.nav.no/finn-nav-kontor${suffix}`
            );
            expect(screen.getByRole("link", { name: rights })).toHaveAttribute(
                "href",
                `https://www.nav.no/klagerettigheter${suffix}`
            );
            expect(
                screen.queryByRole("button", { name: /Klag på vedtaket|Appeal the decision/ })
            ).not.toBeInTheDocument();
            if (locale === "nb") {
                expect(screen.getByText(/Klagefristen har utløpt/)).toHaveTextContent(
                    "Klagefristen har utløpt. Kontakt Nav-kontoret ditt dersom du ikke rakk å klage innen fristen, men fortsatt ønsker å klage på vedtaket. Les mer om dine klagerettigheter."
                );
            }
        }
    );

    it.each([
        ["winter", "2026-01-01", "2026-01-29T22:59:59.999Z"],
        ["summer time transition", "2025-03-10", "2025-04-07T21:59:59.999Z"],
    ])("keeps the deadline day open in Oslo during %s", async (_season, vedtaksdato, now) => {
        vi.setSystemTime(new Date(now));
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={vedtaksdato} kanKlage={true} />);

        expect(await screen.findByRole("button", { name: "Klag på vedtaket" })).toBeInTheDocument();
    });

    it("shows appeal information when digital appeals are unavailable and the deadline has passed", async () => {
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: false })));
        render(<KlageInfo vedtakId="vedtak-1" vedtaksdato="2020-01-01" kanKlage={true} />);

        expect(
            await screen.findByRole("link", { name: "Les mer om dine klagerettigheter og hvordan du klager" })
        ).toHaveAttribute("href", "https://www.nav.no/okonomisk-sosialhjelp#klage");
        expect(screen.queryByRole("link", { name: /klageskjema/ })).not.toBeInTheDocument();
        expect(screen.queryByText(/Klagefristen har utløpt/)).not.toBeInTheDocument();
    });

    it("shows appeal information instead of the digital link for an ineligible decision", async () => {
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
        const dato = new Date().toISOString();
        const { rerender } = render(<KlageInfo vedtakId="vedtak-1" vedtaksdato={dato} kanKlage={true} />);
        expect(await screen.findByRole("button", { name: "Klag på vedtaket" })).toBeInTheDocument();
        rerender(<KlageInfo vedtakId="vedtak-1" vedtaksdato={dato} kanKlage={false} />);
        expect(
            await screen.findByRole("link", { name: "Les mer om dine klagerettigheter og hvordan du klager" })
        ).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Klag på vedtaket" })).not.toBeInTheDocument();
    });
});

describe("KlageInfo knapp avhengig av klagens tilstand", () => {
    const utkast = { klageId: "utkast-1", vedtakId: "vedtak-1", opprettet: "2025-01-01T10:00:00" };
    const sendtKlage = {
        klageId: "klage-1",
        vedtakId: "vedtak-1",
        fiksDigisosId: "soknad-1",
        timestampSendt: Date.now(),
    };
    const renderKlageInfo = (props: Partial<React.ComponentProps<typeof KlageInfo>>) => {
        server.use(http.get(url, () => HttpResponse.json({ kanSendeKlage: true })));
        return render(
            <KlageInfo vedtakId="vedtak-1" vedtaksdato={new Date().toISOString()} kanKlage={true} {...props} />
        );
    };

    it("viser klag på vedtaket-knappen når det ikke finnes noen klage", async () => {
        renderKlageInfo({});

        expect(await screen.findByRole("button", { name: "Klag på vedtaket" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Fortsett på klagen din" })).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /Se klagen/ })).not.toBeInTheDocument();
    });

    it("viser fortsett på klagen-knappen når det finnes et utkast", async () => {
        renderKlageInfo({ utkast });

        expect(await screen.findByRole("link", { name: "Fortsett på klagen din" })).toHaveAttribute(
            "href",
            "/klage/opprett/soknad-1/vedtak-1/utkast-1"
        );
        expect(screen.queryByRole("button", { name: "Klag på vedtaket" })).not.toBeInTheDocument();
    });

    it("viser se klagen og ettersend dokumentasjon-knappen når klagen er sendt inn", async () => {
        renderKlageInfo({ innsendtKlage: sendtKlage });

        expect(await screen.findByRole("link", { name: "Se klagen og ettersend dokumentasjon" })).toHaveAttribute(
            "href",
            "/klage/status/soknad-1/klage-1"
        );
        expect(screen.queryByRole("button", { name: "Klag på vedtaket" })).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Fortsett på klagen din" })).not.toBeInTheDocument();
    });

    it("viser innsendt klage fremfor utkast når begge finnes", async () => {
        renderKlageInfo({ innsendtKlage: sendtKlage, utkast });

        expect(await screen.findByRole("link", { name: "Se klagen og ettersend dokumentasjon" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Fortsett på klagen din" })).not.toBeInTheDocument();
    });
});
