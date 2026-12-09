import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@test/test-utils";
import { server } from "../../../../../../../mocks/server";
import { getGetOrCreateDraftMockHandler } from "@generated/klage-controller/klage-controller.msw";
import StegOppsummering from "./StegOppsummering";
import { KlageFormProvider, type KlageFormContextValue } from "../KlageFormContext";

const baseContext: KlageFormContextValue = {
    isSending: false,
    sendingFeilet: false,
    lagringFeilet: false,
    ikkeTilgjengelig: false,
    klagefristUtlopt: false,
    harInnhold: false,
    kanSlette: false,
    sistLagret: null,
    avbryter: false,
    onAvbryt: vi.fn(),
    onGaVidere: vi.fn(),
    onTilbake: vi.fn(),
    onForkastKlage: vi.fn(),
    fiksDigisosId: "soknad-1",
    vedtakId: "vedtak-1",
    klageId: "klage-1",
    vedtakMottatt: "2025-01-01",
    vedlegg: {
        state: {},
        addUploads: vi.fn(),
        removeUpload: vi.fn(),
        vedleggHarFeil: false,
        alleVedleggLastetOpp: true,
        vedleggKlare: true,
        vedleggLaster: false,
        validUploads: [],
        completeUploads: [],
    },
};

const renderOppsummering = (overrides: Partial<KlageFormContextValue> = {}) =>
    render(
        <KlageFormProvider value={{ ...baseContext, ...overrides }}>
            <StegOppsummering />
        </KlageFormProvider>
    );

const mockUtkast = (begrunnelse: string | undefined) =>
    server.use(
        getGetOrCreateDraftMockHandler({
            klageId: "klage-1",
            opplastedeVedlegg: [],
            vedtakId: "vedtak-1",
            opprettet: "2025-01-01T00:00:00Z",
            sistOppdatert: "2025-01-01T00:00:00Z",
            begrunnelse,
        })
    );

describe("StegOppsummering", () => {
    beforeEach(() => mockUtkast("Begrunnelse"));

    it("viser begrunnelsen hentet fra backend", async () => {
        renderOppsummering();
        expect(await screen.findByText("Begrunnelse")).toBeInTheDocument();
    });

    it("hindrer innsending dersom utkastet er erstattet", async () => {
        server.use(
            getGetOrCreateDraftMockHandler({
                klageId: "annet-utkast",
                vedtakId: "vedtak-1",
                opprettet: "2025-01-01T00:00:00Z",
                sistOppdatert: "2025-01-01T00:00:00Z",
                opplastedeVedlegg: [],
                begrunnelse: "Annen tekst",
            })
        );
        renderOppsummering();
        expect(await screen.findByRole("alert")).toHaveTextContent(/Sending av klage feilet/);
        expect(screen.getByRole("button", { name: "Send inn" })).toBeDisabled();
    });

    it("viser ingen varsler som standard", () => {
        renderOppsummering();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("viser feilvarsel når sending feiler", () => {
        renderOppsummering({ sendingFeilet: true });
        expect(screen.getByRole("alert")).toHaveTextContent(/Sending av klage feilet/);
    });

    it("viser varsel når klage ikke er tilgjengelig", () => {
        renderOppsummering({ ikkeTilgjengelig: true });
        expect(screen.getByRole("alert")).toHaveTextContent(/Klage er ikke tilgjengelig/);
    });

    it("viser empty state når begrunnelse ikke er satt", async () => {
        mockUtkast("");
        renderOppsummering();
        expect(await screen.findByText(/Ingen begrunnelse oppgitt/)).toBeInTheDocument();
    });

    it("viser empty state når begrunnelse mangler", async () => {
        mockUtkast(undefined);
        renderOppsummering();
        expect(await screen.findByText(/Ingen begrunnelse oppgitt/)).toBeInTheDocument();
    });

    it("viser empty state når uploads er tom liste", () => {
        renderOppsummering();
        expect(screen.getByText(/Ingen vedlegg/)).toBeInTheDocument();
    });
});
