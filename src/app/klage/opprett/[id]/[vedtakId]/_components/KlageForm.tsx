"use client";

import { FormProvider, SubmitHandler, useForm, useWatch } from "react-hook-form";
import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { logger } from "@navikt/next-logger";
import { FilUrl } from "@generated/model";
import {
    deleteDraft,
    getGetDraftsQueryKey,
    getHentKlagerQueryKey,
    useSendDraft,
} from "@generated/klage-controller/klage-controller";
import { getHentHendelserBetaQueryKey } from "@generated/hendelse-controller/hendelse-controller";
import { FetchError } from "../../../../../../custom-fetch";

import { MAX_LEN_BACKGROUND } from "../_consts/consts";
import { useBegrunnelseAutosave } from "../_hooks/useBegrunnelseAutosave";

import BekreftForkastModal from "./BekreftForkastModal";
import StegBegrunnelse from "./steg/StegBegrunnelse";
import StegOppsummering from "./steg/StegOppsummering";
import { useDocumentState } from "@components/filopplasting/api/useDocumentState";
import { deleteSubmission } from "@components/filopplasting/api/deleteSubmission";

export type FormValues = {
    background: string | null;
};

const klageSchema = z.object({
    background: z.string().max(MAX_LEN_BACKGROUND, "validering.maksLengde").nullable(),
});

interface Props {
    fiksDigisosId: string;
    vedtakId: string;
    klageId: string;
    initialBegrunnelse?: string;
    vedtakMottatt: string;
    soknadSendt?: string | null;
    navKontor?: string | null;
    vedtaksbrev?: FilUrl;
}

const KlageForm = ({
    fiksDigisosId,
    vedtakId,
    klageId,
    initialBegrunnelse = "",
    vedtaksbrev,
    navKontor,
    soknadSendt,
    vedtakMottatt,
}: Props) => {
    const queryClient = useQueryClient();
    const router = useRouter();
    const [visBekreftForkastModal, setVisBekreftForkastModal] = useState(false);
    const [aktivtSteg, setAktivtSteg] = useState(1);
    const [lagringFeilet, setLagringFeilet] = useState(false);
    const [isSending, startSending] = useTransition();

    const contextId = klageId;
    const {
        state: docState,
        addUploads,
        removeUpload,
        allFilesUploaded,
        allValidated,
        hasFormErrors,
    } = useDocumentState(contextId);
    const vedleggHarFeil =
        !allValidated || hasFormErrors || (docState.uploads ?? []).some((u) => u.status === "FAILED");
    const alleVedleggLastetOpp = allFilesUploaded && (docState.uploads ?? []).every((u) => u.status === "COMPLETE");
    const vedleggKlare = alleVedleggLastetOpp && !vedleggHarFeil;

    const formMethods = useForm<FormValues>({
        resolver: zodResolver(klageSchema),
        defaultValues: {
            background: initialBegrunnelse,
        },
    });
    const { handleSubmit, control } = formMethods;
    const background = useWatch({ control, name: "background" });
    const validUploads = docState.uploads?.filter(
        (upload) => upload.status === "COMPLETE" && !upload.validations?.length
    );
    const harInnhold = Boolean(background?.trim()) || (!!validUploads && validUploads.length > 0);

    const {
        onChange: lagreBegrunnelse,
        flush: flushBegrunnelse,
        avbryt: avbrytLagring,
    } = useBegrunnelseAutosave({ fiksDigisosId, klageId, vedtakId, initialTekst: initialBegrunnelse });

    const sendDraftMutation = useSendDraft();
    const fetchError = sendDraftMutation.error instanceof FetchError ? sendDraftMutation.error : undefined;
    const apiError = (fetchError?.responseBody as { type?: string } | undefined)?.type;
    const ikkeTilgjengelig = fetchError?.status === 403 && apiError === "klage_ikke_tilgjengelig";
    const klagefristUtlopt = fetchError?.status === 400 && apiError === "klagefrist_utlopt";

    const onGaVidere = handleSubmit(async () => {
        if (!harInnhold || !vedleggKlare) return;
        try {
            await flushBegrunnelse();
            setLagringFeilet(false);
            setAktivtSteg(2);
        } catch (error) {
            logger.error(`Lagring av klageutkast feilet før oppsummering ${error}, FiksDigisosId: ${fiksDigisosId}`);
            setLagringFeilet(true);
        }
    });

    const onSubmit: SubmitHandler<FormValues> = () => {
        if (aktivtSteg !== 2 || !harInnhold || !vedleggKlare) return;
        startSending(async () => {
            try {
                await flushBegrunnelse();
                setLagringFeilet(false);
            } catch (error) {
                logger.error(`Lagring av klageutkast feilet før sending ${error}, FiksDigisosId: ${fiksDigisosId}`);
                setLagringFeilet(true);
                return;
            }
            try {
                await sendDraftMutation.mutateAsync({ fiksDigisosId, klageId });

                await Promise.all([
                    queryClient.invalidateQueries({ queryKey: getHentKlagerQueryKey(fiksDigisosId) }),
                    queryClient.invalidateQueries({ queryKey: getGetDraftsQueryKey(fiksDigisosId) }),
                    queryClient.invalidateQueries({ queryKey: getHentHendelserBetaQueryKey(fiksDigisosId) }),
                ]);
                startSending(() => router.push(`/klage/kvittering/${fiksDigisosId}/${klageId}`));
            } catch (error) {
                logger.error(`Opprett klage feilet ved sending til api ${error}, FiksDigisosId: ${fiksDigisosId}`);
            }
        });
    };

    const forkastKlageButtonEvent = () => {
        if (harInnhold) {
            setVisBekreftForkastModal(true);
        } else {
            forkastKlage();
        }
    };

    const navigerTilSoknad = () => {
        setVisBekreftForkastModal(false);
        router.replace(`/soknad/${fiksDigisosId}`);
    };

    const forkastMutation = useMutation({
        mutationFn: async () => {
            avbrytLagring();
            const harOpplastinger = !!docState.uploads && docState.uploads.length > 0;
            if (harOpplastinger && docState.submissionId) {
                try {
                    await deleteSubmission(docState.submissionId);
                } catch (error) {
                    logger.warn(`Sletting av opplastinger feilet ved forkasting av klage: ${error}`);
                }
            } else if (harOpplastinger) {
                logger.warn("Forkaster klage med opplastinger uten submissionId, overlater opprydding til cleanup");
            }
            await deleteDraft(fiksDigisosId, klageId);
        },
        onError: (error) => logger.warn(`Sletting av klageutkast feilet ved forkasting av klage: ${error}`),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: getGetDraftsQueryKey(fiksDigisosId) });
            navigerTilSoknad();
        },
    });

    const forkastKlage = () => forkastMutation.mutate();

    return (
        <>
            <FormProvider {...formMethods}>
                <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-20">
                    {aktivtSteg === 1 && (
                        <StegBegrunnelse
                            vedtaksbrev={vedtaksbrev}
                            vedtaksDato={vedtakMottatt}
                            klageId={klageId}
                            contextId={contextId}
                            vedtakId={vedtakId}
                            docState={docState}
                            addUploads={addUploads}
                            removeUpload={removeUpload}
                            onGaVidere={onGaVidere}
                            onForkastKlage={forkastKlageButtonEvent}
                            onBegrunnelseChange={lagreBegrunnelse}
                            harInnhold={harInnhold}
                            lagringFeilet={lagringFeilet}
                            alleVedleggLastetOpp={alleVedleggLastetOpp}
                            vedleggHarFeil={vedleggHarFeil}
                        />
                    )}

                    {aktivtSteg === 2 && (
                        <StegOppsummering
                            fiksDigisosId={fiksDigisosId}
                            klageId={klageId}
                            isLoading={sendDraftMutation.isPending || isSending}
                            isError={
                                lagringFeilet || (sendDraftMutation.isError && !ikkeTilgjengelig && !klagefristUtlopt)
                            }
                            ikkeTilgjengelig={ikkeTilgjengelig}
                            klagefristUtlopt={klagefristUtlopt}
                            onTilbake={() => setAktivtSteg(1)}
                            uploads={(docState.uploads ?? []).filter((upload) => upload.status === "COMPLETE")}
                            otherInfo={{ navKontor, soknadSendt, vedtakMottatt }}
                        />
                    )}
                </form>
            </FormProvider>

            <BekreftForkastModal
                open={visBekreftForkastModal}
                onClose={() => setVisBekreftForkastModal(false)}
                forkastKlage={forkastKlage}
                isLoading={forkastMutation.isPending}
                isError={forkastMutation.isError}
            />
        </>
    );
};

export default KlageForm;
