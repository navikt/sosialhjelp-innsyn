import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryClient } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({
    redirect: vi.fn(() => {
        throw new Error("NEXT_REDIRECT");
    }),
    tilgjengelig: vi.fn(),
    hentKlage: vi.fn(),
    getDraft: vi.fn(),
    hentSak: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("../../../_utils/isKlageTilgjengelig", () => ({ isKlageTilgjengelig: mocks.tilgjengelig }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@components/breadcrumbs/ClientBreadcrumbs", () => ({ default: () => null }));
vi.mock("./_components/KlageForm", () => ({ default: () => null }));
vi.mock("@generated/ssr/sak-controller/sak-controller", () => ({ hentSakForVedtak: mocks.hentSak }));
vi.mock("@generated/ssr", () => ({
    hentKlageForVedtak: mocks.hentKlage,
    getGetDraftQueryKey: (id: string, vedtakId: string) => [`/draft/${id}/${vedtakId}`],
    // Mirrors the generated prefetch: errors are swallowed, so nothing is cached.
    prefetchGetDraftQuery: async (queryClient: QueryClient, id: string, vedtakId: string) => {
        try {
            queryClient.setQueryData([`/draft/${id}/${vedtakId}`], await mocks.getDraft(id, vedtakId));
        } catch {}
    },
}));
vi.mock("@api/queryClient", async () => {
    const { QueryClient } = await import("@tanstack/react-query");
    return { getQueryClient: () => new QueryClient() };
});

import { AuthenticatedFetchError } from "@api/ssr/authenticatedFetch";
import Page from "./page";
import Oppsummering from "../../../oppsummering/[id]/[vedtakId]/[klageId]/page";

const params = Promise.resolve({ id: "soknad-1", vedtakId: "vedtak-1" });

describe("klage opprett page", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.tilgjengelig.mockResolvedValue(true);
        mocks.hentKlage.mockRejectedValue(new AuthenticatedFetchError("not found", 404, "Not Found", "/klage"));
        mocks.hentSak.mockResolvedValue({ vedtaksdato: "2025-01-01" });
        mocks.getDraft.mockResolvedValue({
            klageId: "fetched-klage-id",
            vedtakId: "vedtak-1",
            begrunnelse: "Lagret tekst",
            sistOppdatert: "2025-01-02T10:00:00Z",
        });
    });

    it("redirects when appeals are unavailable", async () => {
        mocks.tilgjengelig.mockResolvedValue(false);
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/soknad/soknad-1");
        expect(mocks.getDraft).not.toHaveBeenCalled();
    });

    it("redirects to an already submitted appeal", async () => {
        mocks.hentKlage.mockResolvedValue({ klageId: "sendt-1" });
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/kvittering/soknad-1/sendt-1");
        expect(mocks.getDraft).not.toHaveBeenCalled();
    });

    it("redirects from the summary to the receipt if the appeal was sent", async () => {
        mocks.hentKlage.mockResolvedValue({ klageId: "sendt-1" });
        await expect(
            Oppsummering({ params: Promise.resolve({ ...(await params), klageId: "sendt-1" }) })
        ).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/kvittering/soknad-1/sendt-1");
        expect(mocks.getDraft).not.toHaveBeenCalled();
    });

    it("redirects to the editor if the summary points to a previously deleted draft", async () => {
        await expect(
            Oppsummering({ params: Promise.resolve({ ...(await params), klageId: "slettet" }) })
        ).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/opprett/soknad-1/vedtak-1");
    });

    it("hydrates the fetched draft", async () => {
        const element = await Page({ params });
        expect(mocks.getDraft).toHaveBeenCalledWith("soknad-1", "vedtak-1");
        expect(JSON.stringify(element)).toContain('"klageId":"fetched-klage-id"');
        expect(JSON.stringify(element)).toContain('"begrunnelse":"Lagret tekst"');
    });

    it("hydrates null if there is no draft yet", async () => {
        mocks.getDraft.mockResolvedValue(null);
        const element = await Page({ params });
        expect(JSON.stringify(element)).toContain('"data":null');
    });

    it("does not create a draft if checking for an existing appeal fails", async () => {
        mocks.hentKlage.mockRejectedValue(new Error("API unavailable"));
        await expect(Page({ params })).rejects.toThrow("API unavailable");
        expect(mocks.getDraft).not.toHaveBeenCalled();
    });

    it("renders without a hydrated draft when the prefetch fails, leaving the client to retry", async () => {
        mocks.getDraft.mockRejectedValue(new Error("draft unavailable"));
        const element = await Page({ params });
        expect(JSON.stringify(element)).not.toContain('"klageId"');
    });
});
