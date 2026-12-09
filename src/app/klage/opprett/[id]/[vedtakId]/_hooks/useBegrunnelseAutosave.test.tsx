import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { act, renderHook } from "@test/test-utils";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBegrunnelseAutosave } from "./useBegrunnelseAutosave";

const mocks = vi.hoisted(() => ({ save: vi.fn() }));

vi.mock("@navikt/next-logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));
vi.mock("@generated/klage-controller/klage-controller", async () => {
    const { useMutation } = await import("@tanstack/react-query");
    return {
        useUpdateBegrunnelse: ({ mutation }: { mutation: object }) =>
            useMutation({ ...mutation, mutationFn: mocks.save }),
    };
});

const options = { fiksDigisosId: "soknad-1", klageId: "klage-1", vedtakId: "vedtak-1", initialTekst: "" };
const lagringstid = "2025-01-02T10:15:00Z";

const setup = () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(({ tekst }) => useBegrunnelseAutosave({ ...options, tekst }), {
        initialProps: { tekst: "" },
        wrapper,
    });
};

beforeEach(() => {
    vi.useFakeTimers();
    mocks.save.mockReset().mockResolvedValue(lagringstid);
});

afterEach(() => vi.useRealTimers());

describe("useBegrunnelseAutosave", () => {
    it("saves the latest text two seconds after the last change", async () => {
        const { result, rerender } = setup();
        rerender({ tekst: "første" });
        await act(() => vi.advanceTimersByTimeAsync(1500));
        rerender({ tekst: "siste" });
        await act(() => vi.advanceTimersByTimeAsync(1999));
        expect(mocks.save).not.toHaveBeenCalled();
        expect(result.current.sistLagret).toBeNull();

        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(mocks.save).toHaveBeenCalledTimes(1);
        expect(result.current.sistLagret).toEqual(new Date(lagringstid));
        expect(mocks.save).toHaveBeenCalledWith(
            {
                fiksDigisosId: "soknad-1",
                klageId: "klage-1",
                data: { klageId: "klage-1", vedtakId: "vedtak-1", tekst: "siste" },
            },
            expect.anything()
        );
    });

    it("viser ikke ugyldig lagringstid fra backend", async () => {
        mocks.save.mockResolvedValueOnce("ugyldig");
        const { result, rerender } = setup();
        rerender({ tekst: "tekst" });
        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(result.current.sistLagret).toBeNull();
    });

    it("flushes immediately and retries a failed save", async () => {
        mocks.save.mockRejectedValueOnce(new Error("failed"));
        const { result, rerender } = setup();
        rerender({ tekst: "tekst" });

        await act(async () => {
            expect(await result.current.flush()).toBe(false);
        });
        expect(result.current.lagringFeilet).toBe(true);
        await act(async () => {
            expect(await result.current.flush()).toBe(true);
        });
        expect(result.current.lagringFeilet).toBe(false);
        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(mocks.save).toHaveBeenCalledTimes(2);
    });

    it("does not show a flush error when a background save fails", async () => {
        mocks.save.mockRejectedValueOnce(new Error("failed"));
        const { result, rerender } = setup();
        rerender({ tekst: "tekst" });

        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(result.current.lagringFeilet).toBe(false);
        await act(async () => {
            expect(await result.current.flush()).toBe(true);
        });
        expect(mocks.save).toHaveBeenCalledTimes(2);
    });

    it("cancels a pending save on discard or unmount", async () => {
        const { result, rerender, unmount } = setup();
        rerender({ tekst: "forkastet" });
        act(() => result.current.avbryt());
        await act(() => vi.advanceTimersByTimeAsync(2000));
        rerender({ tekst: "forlater siden" });
        unmount();
        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("does not save unchanged or overlength text", async () => {
        const { rerender } = setup();
        await act(() => vi.advanceTimersByTimeAsync(2000));
        rerender({ tekst: "a".repeat(2001) });
        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("waits for an in-flight save before flushing a reverted value", async () => {
        let finishFirst!: () => void;
        mocks.save.mockReturnValueOnce(
            new Promise<void>((resolve) => {
                finishFirst = resolve;
            })
        );
        const { result, rerender } = setup();
        rerender({ tekst: "første" });
        await act(() => vi.advanceTimersByTimeAsync(2000));
        rerender({ tekst: "" });
        let flush!: Promise<boolean>;
        act(() => {
            flush = result.current.flush();
        });
        expect(mocks.save).toHaveBeenCalledTimes(1);
        await act(async () => {
            finishFirst();
            await flush;
        });
        expect(mocks.save).toHaveBeenCalledTimes(2);
        expect(mocks.save.mock.calls[1][0].data.tekst).toBe("");
    });

    it("waits for an in-flight save before deleting the draft", async () => {
        let finishSave!: () => void;
        mocks.save.mockReturnValueOnce(
            new Promise<void>((resolve) => {
                finishSave = resolve;
            })
        );
        const deleteDraft = vi.fn().mockResolvedValue(undefined);
        const client = new QueryClient();
        const wrapper = ({ children }: PropsWithChildren) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
        const { result, rerender } = renderHook(
            ({ tekst }) => {
                const autosave = useBegrunnelseAutosave({ ...options, tekst });
                const deletion = useMutation({ mutationFn: deleteDraft, scope: autosave.scope });
                return { autosave, deletion };
            },
            { initialProps: { tekst: "" }, wrapper }
        );

        rerender({ tekst: "tekst" });
        await act(() => vi.advanceTimersByTimeAsync(2000));
        let deletion!: Promise<unknown>;
        act(() => {
            result.current.autosave.avbryt();
            deletion = result.current.deletion.mutateAsync();
        });
        expect(deleteDraft).not.toHaveBeenCalled();
        await act(async () => {
            finishSave();
            await deletion;
        });
        expect(deleteDraft).toHaveBeenCalledTimes(1);
    });
});
