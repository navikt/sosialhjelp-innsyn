import { act, fireEvent, render as renderWithProviders, screen, waitFor } from "@test/test-utils";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentState, UploadState, ValidationCode } from "@components/filopplasting/api/useDocumentState";
import { FetchError } from "../../../../../../custom-fetch";
import KlageForm from "./KlageForm";
import { NavigationGuardProvider } from "next-navigation-guard";
import type { ReactElement } from "react";
import { format } from "date-fns";

const render = (ui: ReactElement) => renderWithProviders(<NavigationGuardProvider>{ui}</NavigationGuardProvider>);

const mocks = vi.hoisted(() => ({
    onUpdate: undefined as ((state: Partial<DocumentState>) => void) | undefined,
    send: vi.fn(),
    updateBegrunnelse: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    fileSelectProps: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
    useParams: () => ({ id: "soknad-1" }),
}));
vi.mock("@navikt/next-logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));
vi.mock("@components/filopplasting/api/openEventChannel", () => ({
    eventstreamUrl: () => "/status",
    openEventChannel: (_url: string, onUpdate: (state: Partial<DocumentState>) => void) => {
        mocks.onUpdate = onUpdate;
        return () => {};
    },
}));
vi.mock("@components/filopplasting/FileSelectNew", () => ({
    default: (props: unknown) => {
        mocks.fileSelectProps(props);
        return null;
    },
}));
vi.mock("@generated/klage-controller/klage-controller", async () => {
    const { useMutation } = await import("@tanstack/react-query");
    return {
        useSendDraft: () => useMutation({ mutationFn: mocks.send }),
        useUpdateBegrunnelse: () => useMutation({ mutationFn: mocks.updateBegrunnelse }),
        getOrCreateDraft: async () => ({ klageId: "klage-1", begrunnelse: "Begrunnelse", vedtakId: "vedtak-1" }),
        deleteDraft: vi.fn(),
        getHentKlagerQueryKey: () => [],
    };
});

const upload: UploadState = {
    id: "upload-1",
    originalFilename: "vedlegg.pdf",
    converted: false,
    status: "PENDING",
};
const lagringstid = "2025-01-02T10:15:00Z";

const updateUploads = (state: Partial<DocumentState>) => {
    act(() => mocks.onUpdate?.({ submissionId: "submission-1", ...state }));
};

describe("KlageForm opplasting", () => {
    beforeEach(() => {
        mocks.onUpdate = undefined;
        mocks.send.mockReset();
        mocks.updateBegrunnelse.mockReset();
        mocks.updateBegrunnelse.mockResolvedValue(lagringstid);
        mocks.push.mockReset();
        mocks.replace.mockReset();
        mocks.fileSelectProps.mockReset();
    });

    it("viser sletting og sist lagret etter at begrunnelsen er lagret", async () => {
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);
        const slett = screen.getByRole("button", { name: "Slett klagen" });
        expect(slett).toBeDisabled();
        expect(screen.getByText(/For å fortsette/)).toBeVisible();

        await userEvent.type(screen.getByRole("textbox"), "Min begrunnelse");
        expect(slett).toBeEnabled();
        expect(screen.queryByText(/For å fortsette/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Sist lagret:/)).not.toBeInTheDocument();
        expect(
            await screen.findByText(
                `Sist lagret: ${format(new Date(lagringstid), "dd.MM.yyyy 'kl' HH:mm")}`,
                {},
                { timeout: 3000 }
            )
        ).toBeVisible();
    });

    it("viser lagringstid fra utkastet ved gjenåpning", () => {
        render(
            <KlageForm
                fiksDigisosId="soknad-1"
                vedtakId="vedtak-1"
                klageId="klage-1"
                vedtakMottatt="2025-01-01"
                initialBegrunnelse="Lagret"
                initialSistLagret="2025-01-02T10:15:00"
            />
        );
        expect(screen.getByText("Sist lagret: 02.01.2025 kl 10:15")).toBeVisible();
    });

    it("lar brukeren slette etter fullført opplasting", () => {
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);
        const props = mocks.fileSelectProps.mock.lastCall?.[0] as { onUploadsAdded: (uploads: UploadState[]) => void };
        act(() => props.onUploadsAdded([{ ...upload, correlationId: "upload-1" }]));
        expect(screen.getByRole("button", { name: "Avbryt" })).toBeDisabled();
        updateUploads({ uploads: [{ ...upload, correlationId: "upload-1", status: "COMPLETE", filId: "fil-1" }] });
        expect(screen.getByRole("button", { name: "Slett klagen" })).toBeEnabled();
        expect(screen.queryByText(/For å fortsette/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Sist lagret:/)).not.toBeInTheDocument();
    });

    it("lagrer før avbryt og beholder utkastet", async () => {
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);
        await userEvent.type(screen.getByRole("textbox"), "Min begrunnelse");
        await userEvent.click(screen.getByRole("button", { name: "Avbryt" }));
        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
        expect(mocks.updateBegrunnelse).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ tekst: "Min begrunnelse" }) }),
            expect.anything()
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("blir på siden når lagring ved avbryt feiler", async () => {
        mocks.updateBegrunnelse.mockRejectedValue(new Error("nede"));
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);
        await userEvent.type(screen.getByRole("textbox"), "Min begrunnelse");
        await userEvent.click(screen.getByRole("button", { name: "Avbryt" }));
        expect(await screen.findByText(/Vi klarte ikke å lagre klagen din/)).toBeVisible();
        expect(mocks.replace).not.toHaveBeenCalled();
    });

    it("uses the draft ID as the upload context and external reference", () => {
        render(
            <KlageForm
                fiksDigisosId="soknad-1"
                vedtakId="vedtak-1"
                klageId="fetched-klage-id"
                vedtakMottatt="2025-01-01"
            />
        );

        expect(mocks.fileSelectProps).toHaveBeenCalledWith(
            expect.objectContaining({
                contextId: "fetched-klage-id",
                target: { type: "klage", klageId: "fetched-klage-id", navEksternRefId: "fetched-klage-id" },
            })
        );
    });

    it("lagrer begrunnelsen i backend etter en pause i skrivingen, ikke per tegn", async () => {
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        await userEvent.type(screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" }), "Begrunnelse");

        await waitFor(() => expect(mocks.updateBegrunnelse).toHaveBeenCalledTimes(1), { timeout: 3000 });
        expect(mocks.updateBegrunnelse).toHaveBeenCalledWith(
            {
                fiksDigisosId: "soknad-1",
                klageId: "klage-1",
                data: { klageId: "klage-1", vedtakId: "vedtak-1", tekst: "Begrunnelse" },
            },
            expect.anything()
        );
    });

    it("viser lagringsfeil og blir på steg 1 når lagring feiler før oppsummering", async () => {
        mocks.updateBegrunnelse.mockRejectedValue(new Error("nede"));
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        await userEvent.type(screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" }), "Begrunnelse");
        await userEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));

        expect(await screen.findByText(/Vi klarte ikke å lagre klagen din/)).toBeInTheDocument();
        expect(screen.queryByText("Oppsummering av klagen")).not.toBeInTheDocument();
    });

    it("sender utkastet og navigerer til kvittering", async () => {
        mocks.send.mockResolvedValue(undefined);
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        await userEvent.type(screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" }), "Begrunnelse");
        await userEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));
        await userEvent.click(await screen.findByRole("button", { name: "Send inn" }));

        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/klage/kvittering/soknad-1/klage-1"));
    });

    it("venter på at alle vedlegg er fullført før brukeren kan gå videre", async () => {
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);
        updateUploads({
            uploads: [
                upload,
                { ...upload, id: "upload-2", originalFilename: "vedlegg-2.pdf", status: "COMPLETE", filId: "fil-2" },
            ],
        });

        const button = screen.getByRole("button", { name: "Se oppsummering" });
        expect(button).toBeDisabled();
        expect(button).toHaveAccessibleDescription(/Vent til alle vedlegg er lastet opp\./);

        updateUploads({ uploads: [{ ...upload, status: "PROCESSING", filId: "fil-1" }] });
        expect(button).toBeDisabled();

        updateUploads({ uploads: [{ ...upload, status: "COMPLETE" }] });
        expect(button).toBeDisabled();

        updateUploads({ uploads: [{ ...upload, status: "COMPLETE", filId: "fil-1" }] });
        expect(button).toBeEnabled();
        await userEvent.click(button);
        expect(await screen.findByText("Oppsummering av klagen")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "vedlegg.pdf" })).toBeVisible();
        expect(screen.getByRole("link", { name: "vedlegg-2.pdf" })).toBeVisible();

        await userEvent.click(screen.getByRole("button", { name: "Tilbake" }));
        expect(screen.getByRole("button", { name: "Se oppsummering" })).toBeEnabled();
        expect(mocks.fileSelectProps).toHaveBeenLastCalledWith(
            expect.objectContaining({
                docState: expect.objectContaining({
                    uploads: expect.arrayContaining([
                        expect.objectContaining({ id: "upload-1", status: "COMPLETE" }),
                        expect.objectContaining({ id: "upload-2", status: "COMPLETE" }),
                    ]),
                }),
            })
        );
    });

    it.each([
        { name: "valideringsfeil på en fil", uploads: [{ ...upload, validations: [ValidationCode.INVALID_PDF] }] },
        {
            name: "valideringsfeil på opplastingen",
            uploads: [{ ...upload, status: "COMPLETE" as const, filId: "fil-1" }],
            validations: [ValidationCode.TOO_MANY_FILES],
        },
        { name: "mislykket opplasting", uploads: [{ ...upload, status: "FAILED" as const }] },
    ])("hindrer videre navigering ved $name", ({ uploads, validations }) => {
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);
        updateUploads({ uploads, validations });

        const button = screen.getByRole("button", { name: "Se oppsummering" });
        expect(button).toBeDisabled();
        expect(button).toHaveAccessibleDescription(/Fjern vedlegg med feil før du går videre\./);
    });

    it("tillater begrunnelse uten vedlegg og hindrer innsending fra første steg", async () => {
        const { container } = render(
            <KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />
        );
        fireEvent.change(screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" }), {
            target: { value: "Begrunnelse" },
        });
        const button = screen.getByRole("button", { name: "Se oppsummering" });
        expect(button).toBeEnabled();
        await act(async () => {
            fireEvent.submit(container.querySelector("form")!);
        });
        await waitFor(() => expect(mocks.send).not.toHaveBeenCalled());
        await userEvent.click(button);
        expect(await screen.findByText("Oppsummering av klagen")).toBeInTheDocument();
    });

    it("viser veiledning når klagefristen har utløpt ved innsending", async () => {
        mocks.send.mockRejectedValue(
            new FetchError("Bad Request", 400, "Bad Request", "/klage", { type: "klagefrist_utlopt" })
        );
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        await userEvent.type(screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" }), "Begrunnelse");
        await userEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));
        await userEvent.click(await screen.findByRole("button", { name: "Send inn" }));

        expect(await screen.findByText("Klagefristen har gått ut")).toBeInTheDocument();
        expect(screen.getByText(/Den ordinære klagefristen på 4 uker har utløpt/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Kontakt Nav-kontoret ditt" })).toHaveAttribute(
            "href",
            "https://www.nav.no/finn-nav-kontor"
        );
        expect(screen.getByRole("link", { name: "Les om dine klagerettigheter." })).toHaveAttribute(
            "href",
            "https://www.nav.no/klagerettigheter"
        );
        expect(screen.queryByText(/Sending av klage feilet/)).not.toBeInTheDocument();
    });

    it.each([
        { status: 400, error: "annen_feil", message: "Sending av klage feilet" },
        { status: 403, error: "klagefrist_utlopt", message: "Sending av klage feilet" },
        { status: 403, error: "klage_ikke_tilgjengelig", message: "Klage er ikke tilgjengelig for denne søknaden." },
    ])("viser riktig melding for status $status og feil $error", async ({ status, error, message }) => {
        mocks.send.mockRejectedValue(new FetchError("Request failed", status, "Error", "/klage", { type: error }));
        render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

        await userEvent.type(screen.getByRole("textbox", { name: "Hvorfor er du uenig i vedtaket?" }), "Begrunnelse");
        await userEvent.click(screen.getByRole("button", { name: "Se oppsummering" }));
        await userEvent.click(await screen.findByRole("button", { name: "Send inn" }));

        expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
        expect(screen.queryByText("Klagefristen har gått ut")).not.toBeInTheDocument();
    });
});
