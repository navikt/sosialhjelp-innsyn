import { beforeEach, expect, it, vi } from "vitest";
import { act, queryClient, render, screen, waitFor } from "@test/test-utils";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Suspense } from "react";
import { getGetDraftMockHandler, getSendDraftMockHandler } from "@generated/klage-controller/klage-controller.msw";
import { getGetDraftQueryKey, getHentKlagerQueryKey } from "@generated/klage-controller/klage-controller";
import { getHentHendelserBetaQueryKey } from "@generated/hendelse-controller/hendelse-controller";
import type { KlageUtkastDto } from "@generated/model";
import type { DocumentState } from "@components/filopplasting/api/useDocumentState";
import { browserEnv } from "@config/env";
import { server } from "../../../../../../../mocks/server";
import KlageOppsummering from "./KlageOppsummering";

const replace = vi.hoisted(() => vi.fn());
const mocks = vi.hoisted(() => ({
    onUpdate: undefined as ((state: Partial<DocumentState>) => void) | undefined,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), useParams: () => ({ id: "soknad-1" }) }));
vi.mock("@components/filopplasting/api/openEventChannel", () => ({
    eventstreamUrl: () => "/status",
    openEventChannel: (_url: string, onUpdate: typeof mocks.onUpdate) => {
        mocks.onUpdate = onUpdate;
        return () => {};
    },
}));

const id = "soknad-1";
const vedtakId = "vedtak-1";
const klageId = "klage-1";
const utkast: KlageUtkastDto = {
    klageId,
    vedtakId,
    begrunnelse: "Dette er begrunnelsen brukeren ser.",
    opprettet: "2025-01-02T10:00:00Z",
    sistOppdatert: "2025-01-02T10:00:00Z",
    opplastedeVedlegg: [],
};
const sendUrl = `*/api/v1/innsyn/${id}/klage/${klageId}/send`;
beforeEach(() => {
    replace.mockReset();
    mocks.onUpdate = undefined;
    server.use(getGetDraftMockHandler(utkast));
});

const openSummary = async () => {
    render(
        <Suspense fallback={null}>
            <KlageOppsummering fiksDigisosId={id} vedtakId={vedtakId} klageId={klageId} vedtakMottatt="2025-01-01" />
        </Suspense>
    );
    return { user: userEvent.setup(), button: await screen.findByRole("button", { name: "Send inn" }) };
};

it("shows the draft and sends it to the documented endpoint before replacing the summary", async () => {
    const response = Promise.withResolvers<void>();
    const send = vi.fn(() => response.promise);
    server.use(
        getSendDraftMockHandler(
            async ({ params, request }: { params: { fiksDigisosId: string; klageId: string }; request: Request }) => {
                expect(params).toMatchObject({ fiksDigisosId: id, klageId });
                expect(await request.text()).toBe("");
                await send();
            }
        )
    );
    const keys = [getGetDraftQueryKey(id, vedtakId), getHentKlagerQueryKey(id), getHentHendelserBetaQueryKey(id)];
    for (const key of keys.slice(1)) queryClient.setQueryData(key, []);
    const { user, button } = await openSummary();
    expect(screen.getByText(utkast.begrunnelse!)).toBeVisible();
    act(() =>
        mocks.onUpdate?.({
            submissionId: "submission-1",
            uploads: [
                {
                    id: "tus-1",
                    filId: "fil-1",
                    status: "COMPLETE",
                    converted: false,
                    originalFilename: "vedlegg.pdf",
                    url: "/vedlegg.pdf",
                },
            ],
        })
    );
    expect(screen.getByRole("link", { name: "vedlegg.pdf" })).toHaveAttribute(
        "href",
        `${browserEnv.NEXT_PUBLIC_BASE_PATH}/api/upload-api/vedlegg.pdf`
    );
    await user.click(button);
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(button).toBeDisabled();
    expect(replace).not.toHaveBeenCalled();
    response.resolve();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/klage/kvittering/${id}/${klageId}`));
    for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
});

it("opens the receipt when submission reports that the complaint was already sent", async () => {
    server.use(http.post(sendUrl, () => new HttpResponse(null, { status: 409 })));
    const { user, button } = await openSummary();
    await user.click(button);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/klage/kvittering/${id}/${klageId}`));
});

it.each([
    [400, {}, /Gå tilbake og se over begrunnelsen og vedleggene/],
    [400, { type: "klagefrist_utlopt" }, /Klagefristen har gått ut/i],
    [403, { type: "klage_ikke_tilgjengelig" }, /ikke tilgjengelig/i],
    [422, {}, /Du kan ikke klage på dette vedtaket digitalt/],
    [500, {}, /Sending av klage feilet/],
] as const)("shows submission error %s (%j) and keeps the way back", async (status, body, message) => {
    server.use(http.post(sendUrl, () => HttpResponse.json(body, { status })));
    const { user, button } = await openSummary();
    await user.click(button);
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByRole("link", { name: "Tilbake" })).toHaveAttribute("href", `/klage/opprett/${id}/${vedtakId}`);
    expect(replace).not.toHaveBeenCalled();
});
