import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    redirect: vi.fn(() => {
        throw new Error("NEXT_REDIRECT");
    }),
    tilgjengelig: vi.fn(),
    hentKlage: vi.fn(),
    getDraft: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("../../../../_utils/isKlageTilgjengelig", () => ({ isKlageTilgjengelig: mocks.tilgjengelig }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@components/breadcrumbs/ClientBreadcrumbs", () => ({ default: () => null }));
vi.mock("../_components/KlageForm", () => ({ default: () => null }));
vi.mock("@generated/ssr/sak-controller/sak-controller", () => ({
    hentSakForVedtak: vi.fn().mockResolvedValue({ vedtaksdato: "2025-01-01" }),
}));
vi.mock("@generated/ssr", () => ({ hentKlageForVedtak: mocks.hentKlage, getDraft: mocks.getDraft }));

import Page from "./page";

const params = Promise.resolve({ id: "soknad-1", vedtakId: "vedtak-1", klageId: "klage-1" });

describe("klage utkast page", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.tilgjengelig.mockResolvedValue(true);
        mocks.hentKlage.mockRejectedValue(new Error("404"));
    });

    it("redirects to the soknad when klage is not available", async () => {
        mocks.tilgjengelig.mockResolvedValue(false);
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/soknad/soknad-1");
    });

    it("redirects to the status page when a klage is already sent", async () => {
        mocks.hentKlage.mockResolvedValue({ klageId: "sendt-1" });
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/status/soknad-1/sendt-1");
    });

    it("redirects to the soknad when the draft does not exist", async () => {
        mocks.getDraft.mockRejectedValue(new Error("404"));
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/soknad/soknad-1");
    });

    it("redirects to the soknad when the draft belongs to another vedtak", async () => {
        mocks.getDraft.mockResolvedValue({ vedtakId: "vedtak-2", begrunnelse: "tekst" });
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/soknad/soknad-1");
    });

    it("renders the form with the begrunnelse from the backend", async () => {
        mocks.getDraft.mockResolvedValue({ vedtakId: "vedtak-1", begrunnelse: "Lagret tekst" });
        const element = await Page({ params });
        expect(mocks.redirect).not.toHaveBeenCalled();
        expect(JSON.stringify(element)).toContain("Lagret tekst");
    });
});
