import { useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { logger } from "@navikt/next-logger";
import { getHentKlagerQueryKey, useSendDraft } from "@generated/klage-controller/klage-controller";
import { getHentHendelserBetaQueryKey } from "@generated/hendelse-controller/hendelse-controller";
import { FetchError } from "../../../../../../custom-fetch";

interface Options {
    fiksDigisosId: string;
    klageId: string;
    flushBegrunnelse: () => Promise<boolean>;
}

export const useSendDraftMutation = ({ fiksDigisosId, klageId, flushBegrunnelse }: Options) => {
    const queryClient = useQueryClient();
    const router = useRouter();
    const [isSending, startSending] = useTransition();
    const mutation = useSendDraft();
    const fetchError = mutation.error instanceof FetchError ? mutation.error : undefined;
    const apiError = (fetchError?.responseBody as { type?: string } | undefined)?.type;
    const ikkeTilgjengelig = fetchError?.status === 403 && apiError === "klage_ikke_tilgjengelig";
    const klagefristUtlopt = fetchError?.status === 400 && apiError === "klagefrist_utlopt";

    const send = () => {
        startSending(async () => {
            if (!(await flushBegrunnelse())) return;
            try {
                await mutation.mutateAsync({ fiksDigisosId, klageId });
                await Promise.all([
                    queryClient.invalidateQueries({ queryKey: getHentKlagerQueryKey(fiksDigisosId) }),
                    queryClient.invalidateQueries({ queryKey: getHentHendelserBetaQueryKey(fiksDigisosId) }),
                ]);
                startSending(() => router.push(`/klage/kvittering/${fiksDigisosId}/${klageId}`));
            } catch {
                logger.error("Opprett klage feilet ved sending til api");
            }
        });
    };

    return {
        send,
        isPending: mutation.isPending || isSending,
        ikkeTilgjengelig,
        klagefristUtlopt,
        isError: mutation.isError && !ikkeTilgjengelig && !klagefristUtlopt,
    };
};
