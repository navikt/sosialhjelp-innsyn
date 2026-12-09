import { fireEvent, render as renderWithProviders, screen, waitFor } from "@test/test-utils";
import type { useDocumentState } from "@components/filopplasting/api/useDocumentState";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";

import nb from "../../../../../../../messages/nb.json";
import nn from "../../../../../../../messages/nn.json";
import en from "../../../../../../../messages/en.json";
import { server } from "../../../../../../mocks/server";
import {
    getGetOrCreateDraftMockHandler,
    getGetOrCreateDraftResponseMock,
    getUpdateBegrunnelseMockHandler,
} from "@generated/klage-controller/klage-controller.msw";
import KlageForm from "./KlageForm";
import { NavigationGuardProvider } from "next-navigation-guard";
import type { ReactElement } from "react";

const render = (ui: ReactElement) => renderWithProviders(<NavigationGuardProvider>{ui}</NavigationGuardProvider>);

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@navikt/next-logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));
vi.mock("@components/filopplasting/api/useDocumentState", () => ({
    useDocumentState: () =>
        ({
            state: {},
            addUploads: vi.fn(),
            removeUpload: vi.fn(),
            allFilesUploaded: true,
            allValidated: true,
            hasFormErrors: false,
        }) satisfies Partial<ReturnType<typeof useDocumentState>>,
}));
vi.mock("@components/filopplasting/FileSelectNew", () => ({ default: () => null }));

describe("KlageForm tekstlengde", () => {
    beforeEach(() => {
        server.use(
            getUpdateBegrunnelseMockHandler(),
            getGetOrCreateDraftMockHandler(getGetOrCreateDraftResponseMock({ klageId: "klage-1" }))
        );
    });

    it("oppdaterer skjemaverdien og tegntelleren og lagrer automatisk ved skriving", async () => {
        const user = userEvent.setup();
        const saved = vi.fn();
        server.use(
            getUpdateBegrunnelseMockHandler(async ({ request }: { request: Request }) => {
                saved(await request.json());
                return "2025-01-02T10:15:00Z";
            })
        );
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        const next = screen.getByRole("button", { name: "Se oppsummering" });
        expect(next).toBeDisabled();

        await user.type(screen.getByRole("textbox"), "Jeg er uenig");

        expect(screen.getByRole("textbox")).toHaveValue("Jeg er uenig");
        expect(next).toBeEnabled();
        expect(screen.getByText("1988 tegn igjen")).toBeVisible();
        await waitFor(
            () =>
                expect(saved).toHaveBeenCalledWith({
                    klageId: "klage-1",
                    vedtakId: "vedtak-1",
                    tekst: "Jeg er uenig",
                }),
            { timeout: 3000 }
        );
    });

    it.each([
        {
            locale: "nb",
            messages: nb,
            label: "Hvorfor er du uenig i vedtaket?",
            remaining: "1800 tegn igjen",
            excess: "1 tegn for mye",
        },
        {
            locale: "nn",
            messages: nn,
            label: "Kvifor er du usamd i vedtaket?",
            remaining: "1800 teikn igjen",
            excess: "1 teikn for mykje",
        },
        {
            locale: "en",
            messages: en,
            label: "Why do you disagree with the decision?",
            remaining: "1800 characters left",
            excess: "1 over the character limit",
        },
    ])("viser gjenværende tegn på $locale", ({ locale, messages, label, remaining, excess }) => {
        render(
            <NextIntlClientProvider locale={locale} messages={messages} timeZone="Europe/Oslo">
                <KlageForm
                    fiksDigisosId="soknad-1"
                    vedtakId="vedtak-1"
                    klageId="klage-1"
                    vedtakMottatt="2025-01-01"
                    initialBegrunnelse={"a".repeat(200)}
                />
            </NextIntlClientProvider>
        );

        const textarea = screen.getByRole("textbox", { name: label });
        expect(screen.getByText(remaining)).toBeInTheDocument();
        fireEvent.change(textarea, { target: { value: "a".repeat(2001) } });
        expect(screen.getByText(excess)).toBeInTheDocument();
    });

    it("viser riktig antall tegn etter å ha gått tilbake fra oppsummeringen", async () => {
        const saved = vi.fn();
        server.use(
            getUpdateBegrunnelseMockHandler(async ({ request }: { request: Request }) => {
                saved(await request.json());
                return "2025-01-02T10:15:00Z";
            }),
            getGetOrCreateDraftMockHandler(() => {
                expect(saved).toHaveBeenLastCalledWith({
                    klageId: "klage-1",
                    vedtakId: "vedtak-1",
                    tekst: "Min begrunnelse",
                });
                return getGetOrCreateDraftResponseMock({ klageId: "klage-1", begrunnelse: "Min begrunnelse" });
            })
        );
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        const label = "Hvorfor er du uenig i vedtaket?";
        fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: "Min begrunnelse" } });
        fireEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));
        const back = await screen.findByRole("button", { name: "Tilbake" });
        expect(await screen.findByText("Min begrunnelse")).toBeVisible();
        fireEvent.click(back);

        expect(screen.getByRole("textbox", { name: label })).toHaveValue("Min begrunnelse");
        expect(screen.getByText("1985 tegn igjen")).toBeInTheDocument();

        fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: "Ny tekst" } });
        expect(screen.getByText("1992 tegn igjen")).toBeInTheDocument();
        await waitFor(
            () =>
                expect(saved).toHaveBeenLastCalledWith({
                    klageId: "klage-1",
                    vedtakId: "vedtak-1",
                    tekst: "Ny tekst",
                }),
            { timeout: 3000 }
        );
    });

    it("godtar 2000 tegn, men viser feil og hindrer videre navigering ved 2001 tegn", async () => {
        const { unmount } = render(
            <KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />
        );
        const textarea = screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" });
        fireEvent.change(textarea, { target: { value: "a".repeat(2001) } });
        fireEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));
        expect(await screen.findByText("Du kan skrive inn maks 2000 tegn")).toBeInTheDocument();

        fireEvent.change(textarea, { target: { value: "a".repeat(2000) } });
        fireEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));
        await waitFor(() =>
            expect(screen.queryByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" })).not.toBeInTheDocument()
        );
        unmount();
    });
});
