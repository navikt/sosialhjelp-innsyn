import { useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
    getGetDraftQueryKey,
    getHentKlageForVedtakQueryKey,
    useSendDraft,
} from "@generated/klage-controller/klage-controller";
import { getHentHendelserBetaQueryKey } from "@generated/hendelse-controller/hendelse-controller";
import { FetchError } from "../../../../../../../custom-fetch";
import { invaliderKlageoversikt } from "../../../../../_queries/invaliderKlage";

interface Options {
    fiksDigisosId: string;
    klageId: string;
    vedtakId: string;
}

export const useSendDraftMutation = ({ fiksDigisosId, klageId, vedtakId }: Options) => {
    const queryClient = useQueryClient();
    const router = useRouter();
    const [isSending, startSending] = useTransition();
    const mutation = useSendDraft({ mutation: { retry: false } });
    const fetchError = mutation.error instanceof FetchError ? mutation.error : undefined;
    const apiError = (fetchError?.responseBody as { type?: string } | undefined)?.type;
    const ikkeTilgjengelig = fetchError?.status === 403 || apiError === "klage_ikke_tilgjengelig";
    const klagefristUtlopt = fetchError?.status === 400 && apiError === "klagefrist_utlopt";
    const alleredeSendt = fetchError?.status === 409;
    const ugyldigInnhold = fetchError?.status === 400 && !klagefristUtlopt && !ikkeTilgjengelig;
    const kanIkkePaklages = fetchError?.status === 422;

    const send = () => {
        startSending(async () => {
            try {
                await mutation.mutateAsync({ fiksDigisosId, klageId });
            } catch (error) {
                if (!(error instanceof FetchError && error.status === 409)) return;
            }
            await Promise.all([
                invaliderKlageoversikt(queryClient, fiksDigisosId),
                queryClient.invalidateQueries({
                    queryKey: getGetDraftQueryKey(fiksDigisosId, vedtakId),
                    refetchType: "none",
                }),
                queryClient.invalidateQueries({ queryKey: getHentKlageForVedtakQueryKey(fiksDigisosId, vedtakId) }),
                queryClient.invalidateQueries({ queryKey: getHentHendelserBetaQueryKey(fiksDigisosId) }),
            ]);
            startSending(() => router.replace(`/klage/kvittering/${fiksDigisosId}/${klageId}`));
        });
    };

    return {
        send,
        isPending: mutation.isPending || isSending,
        ikkeTilgjengelig,
        klagefristUtlopt,
        ugyldigInnhold,
        kanIkkePaklages,
        isError:
            mutation.isError &&
            !ikkeTilgjengelig &&
            !klagefristUtlopt &&
            !alleredeSendt &&
            !ugyldigInnhold &&
            !kanIkkePaklages,
    };
};
