import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@test/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    getGetDokumentasjonkravBetaQueryKey,
    getGetOppgaverBetaQueryKey,
    GetDokumentasjonkravBetaQueryResult,
    GetOppgaverBetaQueryResult,
} from "@generated/oppgave-controller-v-2/oppgave-controller-v-2";

import useSendVedleggHelperTus from "./useSendVedleggHelperTus";
import { submitUpload } from "./submitUpload";

vi.mock("next/navigation", () => ({
    useParams: () => ({ id: "digisos-id" }),
}));

vi.mock("./submitUpload", () => ({
    submitUpload: vi.fn(),
}));

const createWrapper = (client: QueryClient) => {
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return Wrapper;
};

describe("useSendVedleggHelperTus", () => {
    beforeEach(() => {
        vi.mocked(submitUpload).mockReset();
        vi.mocked(submitUpload).mockResolvedValue(undefined);
    });

    it("markerer oppgave uten tilleggsinformasjon (null) som lastet opp i cachen", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const queryKey = getGetOppgaverBetaQueryKey("digisos-id");
        client.setQueryData<GetOppgaverBetaQueryResult>(queryKey, [
            {
                oppgaveId: "oppgave-1",
                dokumenttype: "Lønnsslipp",
                tilleggsinformasjon: null,
                hendelsereferanse: "ref-1",
                hendelsetype: "dokumentasjonEtterspurt",
                innsendelsesfrist: "2026-12-30",
                erFraInnsyn: true,
                erLastetOpp: false,
                opplastetDato: null,
            },
        ]);

        const onSuccess = vi.fn();
        const { result } = renderHook(
            () =>
                useSendVedleggHelperTus(
                    {
                        dokumentKontekst: "dokumentasjonetterspurt",
                        type: "Lønnsslipp",
                        tilleggsinfo: null,
                        hendelsereferanse: "ref-1",
                        hendelsetype: "dokumentasjonEtterspurt",
                        innsendelsesfrist: "2026-12-30",
                    },
                    onSuccess
                ),
            { wrapper: createWrapper(client) }
        );

        act(() => {
            result.current.upload("submission-1");
        });

        await waitFor(() => {
            expect(result.current.isUploadSuccess).toBe(true);
        });

        const updated = client.getQueryData<GetOppgaverBetaQueryResult>(queryKey);
        expect(updated?.[0].erLastetOpp).toBe(true);
        expect(updated?.[0].opplastetDato).toBeTruthy();
        expect(onSuccess).toHaveBeenCalledOnce();
    });

    it("markerer oppgave uten hendelsereferanse og tilleggsinformasjon som lastet opp uten å treffe dokumentasjonkrav", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const oppgaveKey = getGetOppgaverBetaQueryKey("digisos-id");
        const dokKravKey = getGetDokumentasjonkravBetaQueryKey("digisos-id");

        client.setQueryData<GetOppgaverBetaQueryResult>(oppgaveKey, [
            {
                oppgaveId: "oppgave-2",
                dokumenttype: "Husleie",
                tilleggsinformasjon: null,
                hendelsereferanse: null,
                hendelsetype: "soknad",
                innsendelsesfrist: null,
                erFraInnsyn: false,
                erLastetOpp: false,
                opplastetDato: null,
            },
        ]);
        client.setQueryData<GetDokumentasjonkravBetaQueryResult>(dokKravKey, [
            {
                dokumentasjonkravId: "krav-1",
                dokumentasjonkravReferanse: "krav-ref-1",
                hendelsetidspunkt: "2026-12-09T12:00:00Z",
                status: "RELEVANT",
                utbetalingsReferanse: [],
                tittel: "Annet krav",
                beskrivelse: null,
                erLastetOpp: false,
            },
        ]);

        const { result } = renderHook(
            () =>
                useSendVedleggHelperTus(
                    {
                        dokumentKontekst: "dokumentasjonetterspurt",
                        type: "Husleie",
                        tilleggsinfo: null,
                        hendelsereferanse: null,
                        hendelsetype: "soknad",
                        innsendelsesfrist: null,
                    },
                    vi.fn()
                ),
            { wrapper: createWrapper(client) }
        );

        act(() => {
            result.current.upload("submission-2");
        });

        await waitFor(() => {
            expect(result.current.isUploadSuccess).toBe(true);
        });

        expect(client.getQueryData<GetOppgaverBetaQueryResult>(oppgaveKey)?.[0].erLastetOpp).toBe(true);
        expect(client.getQueryData<GetDokumentasjonkravBetaQueryResult>(dokKravKey)?.[0].erLastetOpp).toBe(false);
    });
});
