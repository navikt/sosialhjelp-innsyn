"use client";

import { FormProvider, SubmitHandler, useForm, useWatch } from "react-hook-form";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import z from "zod";
import { FilUrl } from "@generated/model";

import { MAX_LEN_BACKGROUND } from "../_consts/consts";
import { useBegrunnelseAutosave } from "../_hooks/useBegrunnelseAutosave";
import { useForkastKlage } from "../_hooks/useForkastKlage";
import { useSendDraftMutation } from "../_hooks/useSendDraftMutation";

import BekreftForkastModal from "./BekreftForkastModal";
import StegBegrunnelse from "./steg/StegBegrunnelse";
import StegOppsummering from "./steg/StegOppsummering";
import { useDocumentState } from "@components/filopplasting/api/useDocumentState";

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
    initialSistLagret?: string | null;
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
    initialSistLagret,
    vedtaksbrev,
    navKontor,
    soknadSendt,
    vedtakMottatt,
}: Props) => {
    const [aktivtSteg, setAktivtSteg] = useState(1);
    const [avbryter, setAvbryter] = useState(false);
    const router = useRouter();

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
    const vedleggLaster = (docState.uploads ?? []).some((upload) => ["PENDING", "PROCESSING"].includes(upload.status));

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
        flush: flushBegrunnelse,
        avbryt: avbrytLagring,
        scope: lagringScope,
        lagringFeilet,
        sistLagret,
    } = useBegrunnelseAutosave({
        fiksDigisosId,
        klageId,
        vedtakId,
        initialTekst: initialBegrunnelse,
        initialSistLagret,
        tekst: background ?? "",
    });

    const {
        send,
        isPending: isSending,
        isError: sendingFeilet,
        ikkeTilgjengelig,
        klagefristUtlopt,
    } = useSendDraftMutation({ fiksDigisosId, klageId, flushBegrunnelse });

    const {
        visBekreftModal,
        lukkBekreftModal,
        onForkastKlage,
        forkastKlage,
        isPending: forkasting,
        isError: forkastingFeilet,
    } = useForkastKlage({ fiksDigisosId, klageId, docState, avbrytLagring, lagringScope });

    const onAvbryt = async () => {
        setAvbryter(true);
        if (!(await formMethods.trigger("background"))) {
            setAvbryter(false);
            return;
        }
        if (await flushBegrunnelse()) {
            router.replace(`/soknad/${fiksDigisosId}`);
        } else {
            setAvbryter(false);
        }
    };

    const onGaVidere = handleSubmit(async () => {
        if (!harInnhold || !vedleggKlare) return;
        if (await flushBegrunnelse()) {
            setAktivtSteg(2);
        }
    });

    const onSubmit: SubmitHandler<FormValues> = () => {
        if (aktivtSteg !== 2 || !harInnhold || !vedleggKlare) return;
        send();
    };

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
                            addUploads={(uploads) => {
                                addUploads(uploads);
                            }}
                            removeUpload={removeUpload}
                            onGaVidere={onGaVidere}
                            onForkastKlage={onForkastKlage}
                            onAvbryt={onAvbryt}
                            avbryter={avbryter}
                            vedleggLaster={vedleggLaster}
                            kanSlette={harInnhold || !!docState.uploads?.length}
                            sistLagret={sistLagret}
                            harInnhold={harInnhold}
                            lagringFeilet={lagringFeilet}
                            alleVedleggLastetOpp={alleVedleggLastetOpp}
                            vedleggHarFeil={vedleggHarFeil}
                        />
                    )}

                    {aktivtSteg === 2 && (
                        <StegOppsummering
                            fiksDigisosId={fiksDigisosId}
                            vedtakId={vedtakId}
                            klageId={klageId}
                            isLoading={isSending}
                            isError={lagringFeilet || sendingFeilet}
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
                open={visBekreftModal}
                onClose={lukkBekreftModal}
                forkastKlage={forkastKlage}
                isLoading={forkasting}
                isError={forkastingFeilet}
            />
        </>
    );
};

export default KlageForm;
