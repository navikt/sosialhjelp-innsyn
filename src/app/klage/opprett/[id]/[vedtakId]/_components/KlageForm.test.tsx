import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import type { DocumentState, UploadState, useDocumentState } from "@components/filopplasting/api/useDocumentState";
import userEvent from "@testing-library/user-event";
import { NavigationGuardProvider } from "next-navigation-guard";
import type { ReactElement } from "react";

import { queryClient, screen, waitFor, render as renderWithProviders } from "@test/test-utils";
import { getHentKlagerQueryKey } from "@generated/klage-controller/klage-controller";
import { getDeleteDraftMockHandler, getSendDraftMockHandler } from "@generated/klage-controller/klage-controller.msw";
import { getHentHendelserBetaQueryKey } from "@generated/hendelse-controller/hendelse-controller";
import { server } from "../../../../../../mocks/server";

import KlageForm from "./KlageForm";

const render = (ui: ReactElement) => renderWithProviders(<NavigationGuardProvider>{ui}</NavigationGuardProvider>);

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    replace: vi.fn(),
    deleteSubmission: vi.fn(),
    docState: {} as DocumentState,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, push: mocks.push }) }));
vi.mock("@navikt/next-logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("@components/filopplasting/api/deleteSubmission", () => ({ deleteSubmission: mocks.deleteSubmission }));
vi.mock("@components/filopplasting/api/useDocumentState", () => ({
    useDocumentState: () =>
        ({
            state: mocks.docState,
            addUploads: vi.fn(),
            removeUpload: vi.fn(),
            allFilesUploaded: true,
            allValidated: true,
            hasFormErrors: false,
        }) satisfies Partial<ReturnType<typeof useDocumentState>>,
}));
vi.mock("./steg/StegBegrunnelse", async () => {
    const { useKlageFormContext } = await import("./KlageFormContext");
    return {
        default: function MockStegBegrunnelse() {
            const { onGaVidere, onForkastKlage } = useKlageFormContext();
            return (
                <>
                    <button type="button" onClick={onGaVidere}>
                        Neste
                    </button>
                    <button type="button" onClick={onForkastKlage}>
                        forkast
                    </button>
                </>
            );
        },
    };
});
vi.mock("./steg/StegOppsummering", async () => {
    const { useKlageFormContext } = await import("./KlageFormContext");
    return {
        default: function MockStegOppsummering() {
            const { lagringFeilet, sendingFeilet, ikkeTilgjengelig } = useKlageFormContext();
            return (
                <>
                    <button type="submit">Send klage</button>
                    {(lagringFeilet || sendingFeilet) && <p role="alert">Sending feilet</p>}
                    {ikkeTilgjengelig && <p role="alert">Klage er ikke tilgjengelig</p>}
                </>
            );
        },
    };
});

const historyKey = getHentHendelserBetaQueryKey("soknad-1");
const complaintsKey = getHentKlagerQueryKey("soknad-1");
const otherHistoryKey = getHentHendelserBetaQueryKey("soknad-2");

const completeUpload: UploadState = {
    id: "upload-1",
    filId: "fil-1",
    originalFilename: "fil.pdf",
    status: "COMPLETE",
    converted: false,
};

const renderForm = () =>
    render(<KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" klageId="klage-1" vedtakMottatt="2025-01-01" />);

const submitComplaint = async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: "Neste" }));
    await user.click(await screen.findByRole("button", { name: "Send klage" }));
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.docState = { submissionId: "submission-9", uploads: [completeUpload] };
    mocks.deleteSubmission.mockResolvedValue(undefined);
});

describe("KlageForm innsending", () => {
    beforeEach(() => {
        queryClient.setQueryData(historyKey, []);
        queryClient.setQueryData(complaintsKey, []);
        queryClient.setQueryData(otherHistoryKey, []);
    });

    it("invalidates complaints and history for the application after successful submission", async () => {
        server.use(getSendDraftMockHandler());

        await submitComplaint();

        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/klage/kvittering/soknad-1/klage-1"));
        expect(queryClient.getQueryState(historyKey)?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(complaintsKey)?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(otherHistoryKey)?.isInvalidated).toBe(false);
    });

    it("does not invalidate queries or navigate when submission fails", async () => {
        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/klage-1/send", () =>
                HttpResponse.json({ error: "Sending feilet" }, { status: 500 })
            )
        );
        await submitComplaint();

        expect(await screen.findByRole("alert")).toHaveTextContent("Sending feilet");
        expect(queryClient.getQueryState(historyKey)?.isInvalidated).toBe(false);
        expect(queryClient.getQueryState(complaintsKey)?.isInvalidated).toBe(false);
        expect(mocks.push).not.toHaveBeenCalled();
        expect(mocks.replace).not.toHaveBeenCalled();
    });

    it("shows the unavailable warning when the decision becomes ineligible", async () => {
        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/klage-1/send", () =>
                HttpResponse.json({ type: "klage_ikke_tilgjengelig" }, { status: 403 })
            )
        );
        await submitComplaint();
        expect(await screen.findByRole("alert")).toHaveTextContent("Klage er ikke tilgjengelig");
        expect(mocks.push).not.toHaveBeenCalled();
    });
});

describe("KlageForm forkast", () => {
    beforeEach(() => {
        server.use(getDeleteDraftMockHandler());
    });

    it("keeps the complaint when the confirmation is dismissed", async () => {
        const user = userEvent.setup();
        renderForm();
        await user.click(screen.getByText("forkast"));

        const dialog = await screen.findByRole("dialog", { name: "Er du sikker på at du vil slette klagen?" });
        expect(dialog).toBeVisible();
        expect(dialog).toHaveAccessibleDescription("Hvis du sletter klagen, blir begrunnelsen og vedleggene slettet.");
        await user.click(screen.getByRole("button", { name: "Behold klagen" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(mocks.deleteSubmission).not.toHaveBeenCalled();
        expect(mocks.replace).not.toHaveBeenCalled();
    });

    it("keeps the dialog open while deletion is in progress", async () => {
        mocks.deleteSubmission.mockReturnValue(new Promise(() => {}));
        const user = userEvent.setup();
        renderForm();
        await user.click(screen.getByText("forkast"));
        await user.click(await screen.findByRole("button", { name: "Ja, slett klagen" }));

        await waitFor(() => expect(screen.getByRole("button", { name: "Behold klagen" })).toBeDisabled());
        await user.keyboard("{Escape}");
        expect(screen.getByRole("dialog", { name: "Er du sikker på at du vil slette klagen?" })).toBeVisible();
        expect(mocks.replace).not.toHaveBeenCalled();
    });

    it("deletes by submissionId, not klageId, then navigates to the soknad", async () => {
        renderForm();
        await userEvent.click(screen.getByText("forkast"));
        await userEvent.click(await screen.findByRole("button", { name: "Ja, slett klagen" }));

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
        expect(mocks.deleteSubmission).toHaveBeenCalledTimes(1);
        expect(mocks.deleteSubmission.mock.calls[0][0]).toBe("submission-9");
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    });

    it("still navigates when the delete fails", async () => {
        mocks.deleteSubmission.mockRejectedValue(new Error("boom"));
        renderForm();
        await userEvent.click(screen.getByText("forkast"));
        await userEvent.click(await screen.findByRole("button", { name: "Ja, slett klagen" }));

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
    });

    it("deletes the draft in the backend before navigating", async () => {
        let slettet = false;
        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/klage-1/slett", () => {
                slettet = true;
                return new HttpResponse(null, { status: 200 });
            })
        );
        renderForm();
        await userEvent.click(screen.getByText("forkast"));
        await userEvent.click(await screen.findByRole("button", { name: "Ja, slett klagen" }));

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
        expect(slettet).toBe(true);
    });

    it("keeps the dialog open and shows an error when deleting the draft fails, and allows retry", async () => {
        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/klage-1/slett", () => new HttpResponse(null, { status: 500 }))
        );
        renderForm();
        await userEvent.click(screen.getByText("forkast"));
        await userEvent.click(await screen.findByRole("button", { name: "Ja, slett klagen" }));

        expect(await screen.findByText(/Vi klarte ikke å slette klagen/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Ja, slett klagen" })).toBeInTheDocument();
        expect(mocks.replace).not.toHaveBeenCalled();

        server.use(
            http.post("*/api/v1/innsyn/soknad-1/klage/klage-1/slett", () => new HttpResponse(null, { status: 200 }))
        );
        await userEvent.click(screen.getByRole("button", { name: "Ja, slett klagen" }));

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
    });

    it("deletes a text-only draft after confirmation", async () => {
        mocks.docState = { submissionId: "submission-9", uploads: [] };
        renderForm();
        await userEvent.click(screen.getByText("forkast"));
        await userEvent.click(await screen.findByRole("button", { name: "Ja, slett klagen" }));

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
        expect(mocks.deleteSubmission).not.toHaveBeenCalled();
    });
});
