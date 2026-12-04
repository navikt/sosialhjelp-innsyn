import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    class AuthenticatedFetchError extends Error {
        constructor(public readonly status: number) {
            super("fetch error");
        }
    }
    return {
        redirect: vi.fn(() => {
            throw new Error("NEXT_REDIRECT");
        }),
        tilgjengelig: vi.fn(),
        hentKlage: vi.fn(),
        getDrafts: vi.fn(),
        getDraft: vi.fn(),
        AuthenticatedFetchError,
    };
});

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("../../../_utils/isKlageTilgjengelig", () => ({ isKlageTilgjengelig: mocks.tilgjengelig }));
vi.mock("@generated/ssr", () => ({ hentKlageForVedtak: mocks.hentKlage, getDrafts: mocks.getDrafts }));
vi.mock("@api/ssr/authenticatedFetch", () => ({ AuthenticatedFetchError: mocks.AuthenticatedFetchError }));
vi.mock("@navikt/next-logger", () => ({ logger: { error: vi.fn() } }));

import Page from "./page";

const params = Promise.resolve({ id: "soknad-1", vedtakId: "vedtak-1" });

describe("klage opprett page", () => {
    beforeEach(() => vi.clearAllMocks());

    it("redirects to the soknad when klage is not available", async () => {
        mocks.tilgjengelig.mockResolvedValue(false);
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.tilgjengelig).toHaveBeenCalledWith("soknad-1");
        expect(mocks.redirect).toHaveBeenCalledWith("/soknad/soknad-1");
    });

    it("redirects to the draft when one exists for the vedtak", async () => {
        mocks.tilgjengelig.mockResolvedValue(true);
        mocks.hentKlage.mockRejectedValue(new mocks.AuthenticatedFetchError(404));
        mocks.getDrafts.mockResolvedValue([
            { klageId: "annet", vedtakId: "vedtak-2" },
            { klageId: "utkast-1", vedtakId: "vedtak-1" },
        ]);
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/opprett/soknad-1/vedtak-1/utkast-1");
    });

    it("redirects to the soknad when no draft exists", async () => {
        mocks.tilgjengelig.mockResolvedValue(true);
        mocks.hentKlage.mockRejectedValue(new mocks.AuthenticatedFetchError(404));
        mocks.getDrafts.mockResolvedValue([]);
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledWith("/soknad/soknad-1");
    });

    it("redirects to the existing klage when one exists", async () => {
        mocks.tilgjengelig.mockResolvedValue(true);
        mocks.hentKlage.mockResolvedValue({ klageId: "klage-1" });
        await expect(Page({ params })).rejects.toThrow("NEXT_REDIRECT");
        expect(mocks.redirect).toHaveBeenCalledTimes(1);
        expect(mocks.redirect).toHaveBeenCalledWith("/klage/status/soknad-1/klage-1");
    });
});
