import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { logger } from "@navikt/next-logger";
import { deleteDraft } from "@generated/klage-controller/klage-controller";
import { deleteSubmission } from "@components/filopplasting/api/deleteSubmission";
import type { DocumentState } from "@components/filopplasting/api/useDocumentState";

interface Options {
    fiksDigisosId: string;
    klageId: string;
    docState: DocumentState;
    harInnhold: boolean;
    avbrytLagring: () => void;
    lagringScope: { id: string };
}

export const useForkastKlage = ({
    fiksDigisosId,
    klageId,
    docState,
    harInnhold,
    avbrytLagring,
    lagringScope,
}: Options) => {
    const router = useRouter();
    const [visBekreftModal, setVisBekreftModal] = useState(false);

    const forkastMutation = useMutation({
        scope: lagringScope,
        mutationFn: async () => {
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
        onSuccess: () => {
            setVisBekreftModal(false);
            router.replace(`/soknad/${fiksDigisosId}`);
        },
    });

    const forkastKlage = () => {
        avbrytLagring();
        forkastMutation.mutate();
    };

    const onForkastKlage = () => {
        if (harInnhold) {
            setVisBekreftModal(true);
        } else {
            forkastKlage();
        }
    };

    return {
        visBekreftModal,
        lukkBekreftModal: () => setVisBekreftModal(false),
        onForkastKlage,
        forkastKlage,
        isPending: forkastMutation.isPending,
        isError: forkastMutation.isError,
    };
};
