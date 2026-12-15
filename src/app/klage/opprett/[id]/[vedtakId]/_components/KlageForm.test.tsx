import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@test/test-utils";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Suspense } from "react";
import type { DocumentState } from "@components/filopplasting/api/useDocumentState";
import { getDeleteDraftMockHandler, getUpsertDraftMockHandler } from "@generated/klage-controller/klage-controller.msw";
import type { KlageUtkastDto, KlageUtkastInput } from "@generated/model";
import { server } from "../../../../../../mocks/server";
import KlageForm from "./KlageForm";

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    replace: vi.fn(),
    startUpload: vi.fn(),
    getTusUploader: vi.fn(),
    onUpdate: undefined as ((state: Partial<DocumentState>) => void) | undefined,
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
    useParams: () => ({ id: "soknad-1" }),
}));
vi.mock("@components/filopplasting/api/openEventChannel", () => ({
    eventstreamUrl: () => "/status",
    openEventChannel: (_url: string, onUpdate: typeof mocks.onUpdate) => {
        mocks.onUpdate = onUpdate;
        return () => {};
    },
}));
vi.mock("@components/filopplasting/utils/tusUploader", () => ({ getTusUploader: mocks.getTusUploader }));

const utkastUrl = "*/api/v1/innsyn/soknad-1/vedtak-1/klage/utkast";
const utkast: KlageUtkastDto = {
    klageId: "klage-fra-api",
    vedtakId: "vedtak-1",
    opprettet: "2025-01-02T10:00:00Z",
    sistOppdatert: "2025-01-02T10:00:00Z",
    opplastedeVedlegg: [],
};

const put = vi.fn<(data: KlageUtkastInput) => Promise<KlageUtkastDto>>();

beforeEach(() => {
    vi.clearAllMocks();
    put.mockReset();
    put.mockImplementation(async (data) => ({ ...utkast, ...data }));
    mocks.getTusUploader.mockReturnValue({ start: mocks.startUpload });
    mocks.onUpdate = undefined;
    server.use(
        http.get(utkastUrl, () => HttpResponse.json(null)),
        getUpsertDraftMockHandler(async ({ request }) => put((await request.json()) as KlageUtkastInput))
    );
});

const openForm = async () => {
    const { container } = render(
        <Suspense fallback={null}>
            <KlageForm fiksDigisosId="soknad-1" vedtakId="vedtak-1" vedtakMottatt="2025-01-01" />
        </Suspense>
    );
    const textbox = await screen.findByRole("textbox");
    return {
        textbox,
        fileInput: container.querySelector<HTMLInputElement>('input[type="file"]')!,
        user: userEvent.setup(),
    };
};

it("writes only on blur and skips unchanged text after the first save", async () => {
    const { textbox, user } = await openForm();
    await user.type(textbox, "Første tekst");
    expect(put).not.toHaveBeenCalled();
    await user.tab();
    await screen.findByText(/Sist lagret:/);
    expect(put.mock.calls).toEqual([[{ begrunnelse: "Første tekst" }]]);

    await user.click(textbox);
    await user.tab();
    await user.type(textbox, " med tillegg");
    await user.tab();
    await waitFor(() =>
        expect(put.mock.calls).toEqual([
            [{ begrunnelse: "Første tekst" }],
            [{ begrunnelse: "Første tekst med tillegg" }],
        ])
    );
});

it("waits for the save before continuing with the returned klageId", async () => {
    const response = Promise.withResolvers<KlageUtkastDto>();
    put.mockReturnValue(response.promise);
    const { textbox, user } = await openForm();
    await user.type(textbox, "Begrunnelse");
    const button = screen.getByRole("button", { name: "Se oppsummering" });
    await user.click(button);

    await waitFor(() => expect(put).toHaveBeenCalledOnce());
    expect(mocks.push).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    response.resolve({ ...utkast, begrunnelse: "Begrunnelse" });
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/klage/oppsummering/soknad-1/vedtak-1/klage-fra-api"));
    expect(put).toHaveBeenCalledOnce();
});

it("queues a second blur save behind the first so the latest text wins", async () => {
    const response = Promise.withResolvers<KlageUtkastDto>();
    put.mockReturnValueOnce(response.promise);
    const { textbox } = await openForm();
    fireEvent.change(textbox, { target: { value: "Første tekst" } });
    fireEvent.blur(textbox);
    await waitFor(() => expect(put).toHaveBeenCalledOnce());

    fireEvent.change(textbox, { target: { value: "Ny tekst" } });
    fireEvent.blur(textbox);
    expect(put).toHaveBeenCalledOnce();
    response.resolve({ ...utkast, begrunnelse: "Første tekst" });
    await waitFor(() =>
        expect(put.mock.calls).toEqual([[{ begrunnelse: "Første tekst" }], [{ begrunnelse: "Ny tekst" }]])
    );
});

it("does not start an upload if the first draft save fails", async () => {
    server.use(http.put(utkastUrl, () => new HttpResponse(null, { status: 422 })));
    const { fileInput } = await openForm();
    fireEvent.change(fileInput, {
        target: { files: [new File(["test"], "vedlegg.pdf", { type: "application/pdf" })] },
    });
    expect(await screen.findByText(/Du kan ikke klage på dette vedtaket digitalt/)).toBeVisible();
    expect(mocks.startUpload).not.toHaveBeenCalled();
});

it.each(["", "Tekst før vedlegg"])("creates a draft before uploading with text %j", async (text) => {
    const response = Promise.withResolvers<KlageUtkastDto>();
    put.mockReturnValue(response.promise);
    const { fileInput, textbox, user } = await openForm();
    if (!text) {
        await user.click(screen.getByRole("button", { name: "Se oppsummering" }));
        expect(await screen.findByText("For å fortsette må du skrive hvorfor du er uenig i vedtaket.")).toBeVisible();
    }
    if (text) await user.type(textbox, text);
    fireEvent.change(fileInput, {
        target: { files: [new File(["test"], "vedlegg.pdf", { type: "application/pdf" })] },
    });
    await waitFor(() => expect(put).toHaveBeenCalledWith({ begrunnelse: text || null }));
    expect(mocks.startUpload).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Se oppsummering" })).toBeDisabled();
    response.resolve({ ...utkast, begrunnelse: text || null });

    await waitFor(() =>
        expect(mocks.getTusUploader).toHaveBeenCalledWith(
            expect.objectContaining({
                contextId: utkast.klageId,
                target: { type: "klage", klageId: utkast.klageId, navEksternRefId: utkast.klageId },
            })
        )
    );
    expect(mocks.startUpload).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Se oppsummering" })).toBeDisabled();

    const [{ correlationId }] = mocks.getTusUploader.mock.lastCall!;
    act(() =>
        mocks.onUpdate?.({
            submissionId: "submission-1",
            uploads: [
                {
                    id: "tus-1",
                    correlationId,
                    filId: "fil-1",
                    status: "COMPLETE",
                    converted: false,
                    originalFilename: "vedlegg.pdf",
                    url: "/vedlegg.pdf",
                },
            ],
        })
    );
    expect(screen.getByRole("button", { name: "Se oppsummering" })).toBeEnabled();
    expect(screen.queryByText("For å fortsette må du skrive hvorfor du er uenig i vedtaket.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Se oppsummering" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/klage/oppsummering/soknad-1/vedtak-1/klage-fra-api"));
});

it.each(["", "   "])("validates missing content on submit for text %j", async (text) => {
    const { textbox, user } = await openForm();
    expect(textbox).not.toHaveAttribute("aria-invalid", "true");
    fireEvent.change(textbox, { target: { value: text } });
    const button = screen.getByRole("button", { name: "Se oppsummering" });
    expect(button).toBeEnabled();
    await user.click(button);
    expect(await screen.findByText("For å fortsette må du skrive hvorfor du er uenig i vedtaket.")).toBeVisible();
    expect(textbox).toHaveAttribute("aria-invalid", "true");
    expect(put).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
});

it("preserves the text on save failure and allows retrying", async () => {
    server.use(http.put(utkastUrl, () => new HttpResponse(null, { status: 500 }), { once: true }));
    const { textbox, user } = await openForm();
    await user.type(textbox, "Begrunnelse");
    await user.tab();
    expect(await screen.findByText(/Vi klarte ikke å lagre klagen din/)).toBeVisible();
    expect(textbox).toHaveValue("Begrunnelse");
    expect(mocks.push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Se oppsummering" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledOnce());
});

it("blocks every action over the length limit and clears the error when the text is fixed", async () => {
    const { textbox, fileInput, user } = await openForm();
    fireEvent.change(textbox, { target: { value: "a".repeat(2001) } });
    const melding = "Du kan skrive inn maks 2000 tegn";

    await user.click(screen.getByRole("button", { name: "Se oppsummering" }));
    expect(await screen.findByText(melding)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Avbryt" }));
    fireEvent.change(fileInput, {
        target: { files: [new File(["test"], "vedlegg.pdf", { type: "application/pdf" })] },
    });
    expect(put).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.startUpload).not.toHaveBeenCalled();

    fireEvent.change(textbox, { target: { value: "a".repeat(2000) } });
    await waitFor(() => expect(screen.queryByText(melding)).not.toBeInTheDocument());
});

it("does not create a draft on open or when leaving without changes", async () => {
    const { user } = await openForm();
    await user.click(screen.getByRole("button", { name: "Avbryt" }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
    expect(put).not.toHaveBeenCalled();
});

it("saves the text before leaving", async () => {
    const { textbox, user } = await openForm();
    await user.type(textbox, "Tekst");
    await user.click(screen.getByRole("button", { name: "Avbryt" }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
    expect(put.mock.calls).toEqual([[{ begrunnelse: "Tekst" }]]);
});

it("deletes a confirmed draft before returning to the case", async () => {
    const response = Promise.withResolvers<void>();
    const slett = vi.fn(() => response.promise);
    server.use(
        http.get(utkastUrl, () => HttpResponse.json({ ...utkast, begrunnelse: "Lagret" })),
        getDeleteDraftMockHandler(({ params }: { params: { klageId: string } }) => {
            expect(params.klageId).toBe(utkast.klageId);
            return slett();
        })
    );
    const { user } = await openForm();
    await user.click(screen.getByRole("button", { name: "Slett klagen" }));
    await user.click(screen.getByRole("button", { name: "Ja, slett klagen" }));
    await waitFor(() => expect(slett).toHaveBeenCalledOnce());
    expect(mocks.replace).not.toHaveBeenCalled();
    response.resolve();
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/soknad/soknad-1"));
});
