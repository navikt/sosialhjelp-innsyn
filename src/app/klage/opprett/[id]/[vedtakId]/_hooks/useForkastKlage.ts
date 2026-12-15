import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { logger } from "@navikt/next-logger";
import { deleteDraft, getGetDraftQueryKey } from "@generated/klage-controller/klage-controller";
import { deleteSubmission } from "@components/filopplasting/api/deleteSubmission";
import type { DocumentState } from "@components/filopplasting/api/useDocumentState";
import { invaliderKlageoversikt } from "../../../../_queries/invaliderKlage";

interface Options {
    fiksDigisosId: string;
    vedtakId: string;
    docState: DocumentState;
    lagringScope: { id: string };
}

export const useForkastKlage = ({ fiksDigisosId, vedtakId, docState, lagringScope }: Options) => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const queryKey = getGetDraftQueryKey(fiksDigisosId, vedtakId);
    const [visBekreftModal, setVisBekreftModal] = useState(false);

    const forkastMutation = useMutation({
        scope: lagringScope,
        mutationFn: async (klageId: string) => {
            const harOpplastinger = !!docState.uploads && docState.uploads.length > 0;
            if (harOpplastinger && docState.submissionId) {
                try {
                    await deleteSubmission(docState.submissionId);
                } catch {
                    logger.warn("Sletting av opplastinger feilet ved forkasting av klage");
                }
            } else if (harOpplastinger) {
                logger.warn("Forkaster klage med opplastinger uten submissionId, overlater opprydding til cleanup");
            }
            await deleteDraft(fiksDigisosId, klageId);
        },
        onError: () => logger.warn("Sletting av klageutkast feilet ved forkasting av klage"),
        onSuccess: async () => {
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData(queryKey, null);
            await invaliderKlageoversikt(queryClient, fiksDigisosId);
            router.replace(`/soknad/${fiksDigisosId}`);
        },
    });

    const onForkastKlage = () => setVisBekreftModal(true);

    return {
        visBekreftModal,
        lukkBekreftModal: () => setVisBekreftModal(false),
        onForkastKlage,
        forkastKlage: forkastMutation.mutate,
        isPending: forkastMutation.isPending,
        isError: forkastMutation.isError,
    };
};
