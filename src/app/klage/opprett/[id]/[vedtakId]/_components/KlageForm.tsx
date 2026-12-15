"use client";

import { SyntheticEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { format, isValid, parseISO } from "date-fns";
import { ArrowRightIcon, FilePdfIcon, TrashIcon } from "@navikt/aksel-icons";
import { BodyShort, Button, HStack, InlineMessage, Label, Provider, Textarea, VStack } from "@navikt/ds-react";
import { en, nb, nn } from "@navikt/ds-react/locales";
import type { FilUrl } from "@generated/model";
import { useGetDraftSuspense } from "@generated/klage-controller/klage-controller";
import DigisosLinkCard from "@components/statusCard/DigisosLinkCard";
import FileSelectNew from "@components/filopplasting/FileSelectNew";
import { FetchError } from "../../../../../../custom-fetch";
import { MAX_LEN_BACKGROUND } from "../_consts/consts";
import { useForkastKlage } from "../_hooks/useForkastKlage";
import { useKlageVedlegg } from "../_hooks/useKlageVedlegg";
import BekreftForkastModal from "./BekreftForkastModal";
import useSaveKlageDraft from "../_hooks/useSaveKlageDraft";

interface Props {
    fiksDigisosId: string;
    vedtakId: string;
    vedtakMottatt: string;
    vedtaksbrev?: FilUrl;
}

type Valideringsmodus = "lagre" | "fortsett";

const akselLocales = { nb, nn, en };

const StatusMessage = ({
    error,
    isPending,
    sistLagret,
}: {
    error: Error | null;
    isPending: boolean;
    sistLagret: Date | null;
}) => {
    const t = useTranslations("KlageForm");
    if (error instanceof FetchError && error.status === 422) return t("kanIkkePaklages");
    if (error instanceof FetchError && error.status === 409) return t("alleredeSendt");
    if (error) return t("lagringFeilet");
    if (isPending) return t("lagrer");
    if (sistLagret && isValid(sistLagret))
        return t("sistLagret", { dato: format(sistLagret, "dd.MM.yyyy"), tid: format(sistLagret, "HH:mm") });
    return null;
};

const KlageForm = ({ fiksDigisosId, vedtakId, vedtakMottatt, vedtaksbrev }: Props) => {
    const t = useTranslations("KlageForm");
    const locale = useLocale();
    const router = useRouter();
    const { data: utkast, queryKey: draftKey } = useGetDraftSuspense(fiksDigisosId, vedtakId);
    const [begrunnelse, setBegrunnelse] = useState(utkast?.begrunnelse ?? "");
    const { isPending, error, cancelAutosave, scope, lagre, erEndret } = useSaveKlageDraft(
        fiksDigisosId,
        vedtakId,
        draftKey,
        begrunnelse
    );
    const vedlegg = useKlageVedlegg(utkast?.klageId);
    const forkast = useForkastKlage({ fiksDigisosId, vedtakId, docState: vedlegg.state, lagringScope: scope });

    const [navigerer, startTransition] = useTransition();
    const [forberederOpplasting, setForberederOpplasting] = useState(false);
    const [valideringsmodus, setValideringsmodus] = useState<Valideringsmodus | null>(null);

    const opptatt = navigerer || forberederOpplasting || forkast.isPending;
    const beskjed = vedlegg.vedleggHarFeil
        ? "vedleggHarFeil"
        : forberederOpplasting || !vedlegg.alleVedleggLastetOpp
          ? "vedleggLaster"
          : undefined;

    const valider = (modus: Valideringsmodus) => {
        if (begrunnelse.length > MAX_LEN_BACKGROUND)
            return t("validering.maksLengde", { maksLengde: MAX_LEN_BACKGROUND });
        if (modus === "fortsett" && !begrunnelse.trim() && vedlegg.validUploads.length === 0)
            return t("manglerInnhold");
        return undefined;
    };

    const feil = valideringsmodus ? valider(valideringsmodus) : undefined;
    const kanLagre = (modus: Valideringsmodus) => {
        setValideringsmodus(modus);
        return !valider(modus);
    };

    const ikkeKlar = opptatt || !vedlegg.vedleggKlare;
    const fortsett = (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (ikkeKlar || !kanLagre("fortsett")) return;
        cancelAutosave();
        startTransition(async () => {
            try {
                const lagret = await lagre(begrunnelse);
                startTransition(() =>
                    router.push(`/klage/oppsummering/${fiksDigisosId}/${vedtakId}/${lagret.klageId}`)
                );
            } catch {
                // Lagringsfeilen vises i statusfeltet.
            }
        });
    };

    const avbryt = () => {
        if (opptatt || vedlegg.vedleggLaster || !kanLagre("lagre")) return;
        cancelAutosave();
        startTransition(async () => {
            try {
                if (erEndret(begrunnelse)) await lagre(begrunnelse);
                startTransition(() => router.replace(`/soknad/${fiksDigisosId}`));
            } catch {
                // Lagringsfeilen vises i statusfeltet.
            }
        });
    };

    const prepareUpload = async () => {
        if (!kanLagre("lagre")) throw new Error(valider("lagre"));
        let klage = utkast;
        if (!klage) {
            cancelAutosave();
            setForberederOpplasting(true);
            try {
                klage = await lagre(begrunnelse);
            } finally {
                setForberederOpplasting(false);
            }
        }
        return {
            contextId: klage.klageId,
            target: { type: "klage" as const, klageId: klage.klageId, navEksternRefId: klage.klageId },
        };
    };

    const sistLagret = utkast ? parseISO(utkast.sistOppdatert) : null;

    return (
        <>
            <VStack asChild gap="space-56">
                <form onSubmit={fortsett} noValidate>
                    {vedtaksbrev && (
                        <VStack gap="space-8">
                            <Label>{t("vedtaketDuKlagerPa")}</Label>
                            <DigisosLinkCard
                                dataColor="accent"
                                cardIcon="external-link"
                                href={vedtaksbrev.url}
                                openInNewTab
                                icon={<FilePdfIcon title={t("pdf")} />}
                                description={t("mottatt", { dato: parseISO(vedtakMottatt) })}
                            >
                                {t("vedtaksBrev")}
                            </DigisosLinkCard>
                        </VStack>
                    )}
                    <Provider
                        locale={akselLocales[locale as keyof typeof akselLocales] ?? nb}
                        translations={{
                            Textarea: {
                                maxLength: t.raw("textarea.maxLength"),
                                charsLeft: t.raw("textarea.charsLeft"),
                                charsTooMany: t.raw("textarea.charsTooMany"),
                            },
                        }}
                    >
                        <Textarea
                            value={begrunnelse}
                            onChange={(event) => setBegrunnelse(event.target.value)}
                            resize
                            maxLength={MAX_LEN_BACKGROUND}
                            label={t("bakgrunn.label")}
                            description={t("bakgrunn.beskrivelse", { maksLengde: MAX_LEN_BACKGROUND })}
                            readOnly={opptatt}
                            error={feil}
                        />
                    </Provider>
                    <FileSelectNew
                        contextId={utkast?.klageId ?? vedtakId}
                        prepareUpload={prepareUpload}
                        docState={vedlegg.state}
                        onUploadsAdded={vedlegg.addUploads}
                        onUploadRemoved={vedlegg.removeUpload}
                        filesLabel={t("filOpplasting.vedlegg", { count: vedlegg.state.uploads?.length ?? 0 })}
                        label={t("filOpplasting.label")}
                        description={t("filOpplasting.beskrivelse")}
                        isPending={opptatt}
                    />
                    <VStack gap="space-16" align="start">
                        {beskjed && (
                            <InlineMessage
                                id="klage-kan-ikke-ga-videre"
                                status={vedlegg.vedleggHarFeil ? "warning" : "info"}
                                role="status"
                            >
                                {t(beskjed)}
                            </InlineMessage>
                        )}
                        <BodyShort size="small" textColor="subtle" aria-live="polite">
                            <StatusMessage error={error} isPending={isPending} sistLagret={sistLagret} />
                        </BodyShort>
                        <HStack gap="space-16">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={avbryt}
                                disabled={opptatt || vedlegg.vedleggLaster}
                            >
                                {t("forkastKlageKnapp")}
                            </Button>
                            <Button
                                type="submit"
                                disabled={opptatt || !vedlegg.alleVedleggLastetOpp}
                                aria-describedby={beskjed ? "klage-kan-ikke-ga-videre" : undefined}
                                icon={<ArrowRightIcon aria-hidden />}
                                iconPosition="right"
                            >
                                {t("gaVidereKnapp")}
                            </Button>
                        </HStack>
                        {utkast && (
                            <Button
                                type="button"
                                variant="tertiary"
                                data-color="danger"
                                icon={<TrashIcon aria-hidden />}
                                disabled={opptatt || vedlegg.vedleggLaster}
                                onClick={forkast.onForkastKlage}
                            >
                                {t("slettKlageKnapp")}
                            </Button>
                        )}
                    </VStack>
                </form>
            </VStack>
            {utkast && (
                <BekreftForkastModal
                    open={forkast.visBekreftModal}
                    onClose={forkast.lukkBekreftModal}
                    forkastKlage={() => forkast.forkastKlage(utkast.klageId)}
                    isLoading={forkast.isPending}
                    isError={forkast.isError}
                />
            )}
        </>
    );
};

export default KlageForm;
