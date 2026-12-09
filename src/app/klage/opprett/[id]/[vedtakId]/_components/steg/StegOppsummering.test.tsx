import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@test/test-utils";
import { server } from "../../../../../../../mocks/server";
import { getGetOrCreateDraftMockHandler } from "@generated/klage-controller/klage-controller.msw";
import StegOppsummering from "./StegOppsummering";

const baseProps = {
    isLoading: false,
    isError: false,
    onTilbake: vi.fn(),
    fiksDigisosId: "soknad-1",
    vedtakId: "vedtak-1",
    klageId: "klage-1",
    uploads: [],
    otherInfo: { vedtakMottatt: "2025-01-01" },
};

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
        render(<StegOppsummering {...baseProps} />);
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
        render(<StegOppsummering {...baseProps} />);
        expect(await screen.findByRole("alert")).toHaveTextContent(/Sending av klage feilet/);
        expect(screen.getByRole("button", { name: "Send inn" })).toBeDisabled();
    });

    it("viser ingen varsler som standard", () => {
        render(<StegOppsummering {...baseProps} />);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("viser feilvarsel når sending feiler", () => {
        render(<StegOppsummering {...baseProps} isError />);
        expect(screen.getByRole("alert")).toHaveTextContent(/Sending av klage feilet/);
    });

    it("viser varsel når klage ikke er tilgjengelig", () => {
        render(<StegOppsummering {...baseProps} ikkeTilgjengelig />);
        expect(screen.getByRole("alert")).toHaveTextContent(/Klage er ikke tilgjengelig/);
    });

    it("viser empty state når begrunnelse ikke er satt", async () => {
        mockUtkast("");
        render(<StegOppsummering {...baseProps} />);
        expect(await screen.findByText(/Ingen begrunnelse oppgitt/)).toBeInTheDocument();
    });

    it("viser empty state når begrunnelse mangler", async () => {
        mockUtkast(undefined);
        render(<StegOppsummering {...baseProps} />);
        expect(await screen.findByText(/Ingen begrunnelse oppgitt/)).toBeInTheDocument();
    });

    it("viser empty state når uploads er tom liste", () => {
        render(<StegOppsummering {...baseProps} uploads={[]} />);
        expect(screen.getByText(/Ingen vedlegg/)).toBeInTheDocument();
    });
});
