import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    redirect: vi.fn(() => {
        throw new Error("NEXT_REDIRECT");
    }),
    tilgjengelig: vi.fn(),
    hentKlage: vi.fn(),
    getOrCreateDraft: vi.fn(),
    hentSak: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("../../../_utils/isKlageTilgjengelig", () => ({ isKlageTilgjengelig: mocks.tilgjengelig }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@components/breadcrumbs/ClientBreadcrumbs", () => ({ default: () => null }));
vi.mock("./_components/KlageForm", () => ({ default: () => null }));
vi.mock("@generated/ssr/sak-controller/sak-controller", () => ({ hentSakForVedtak: mocks.hentSak }));
vi.mock("@generated/ssr", () => ({ hentKlageForVedtak: mocks.hentKlage, getOrCreateDraft: mocks.getOrCreateDraft }));

import { AuthenticatedFetchError } from "@api/ssr/authenticatedFetch";
import Page from "./page";

const params = Promise.resolve({ id: "soknad-1", vedtakId: "vedtak-1" });

describe("klage opprett page", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.tilgjengelig.mockResolvedValue(true);
        mocks.hentKlage.mockRejectedValue(new AuthenticatedFetchError("not found", 404, "Not Found", "/klage"));
        mocks.hentSak.mockResolvedValue({ vedtaksdato: "2025-01-01" });
        mocks.getOrCreateDraft.mockResolvedValue({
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
        expect(mocks.getOrCreateDraft).not.toHaveBeenCalled();
    });

    it("redirects to an already submitted appeal", async () => {
        mocks.hentKlage.mockResolvedValue({ klageId: "sendt-1" });
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/status/soknad-1/sendt-1");
        expect(mocks.getOrCreateDraft).not.toHaveBeenCalled();
    });

    it("renders the fetched draft using the returned klageId", async () => {
        const element = await Page({ params });
        expect(mocks.getOrCreateDraft).toHaveBeenCalledWith("soknad-1", "vedtak-1");
        expect(JSON.stringify(element)).toContain('"klageId":"fetched-klage-id"');
        expect(JSON.stringify(element)).toContain('"initialBegrunnelse":"Lagret tekst"');
        expect(JSON.stringify(element)).toContain('"initialSistLagret":"2025-01-02T10:00:00Z"');
    });

    it("does not create a draft if checking for an existing appeal fails", async () => {
        mocks.hentKlage.mockRejectedValue(new Error("API unavailable"));
        await expect(Page({ params })).rejects.toThrow("API unavailable");
        expect(mocks.getOrCreateDraft).not.toHaveBeenCalled();
    });

    it("propagates draft retrieval errors", async () => {
        mocks.getOrCreateDraft.mockRejectedValue(new Error("draft unavailable"));
        await expect(Page({ params })).rejects.toThrow("draft unavailable");
    });
});
