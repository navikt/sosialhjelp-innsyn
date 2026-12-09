"use client";

import { ArrowLeftIcon, PaperplaneIcon } from "@navikt/aksel-icons";
import { BodyShort, Button, FormSummary, GuidePanel, HStack, Link, LocalAlert, VStack } from "@navikt/ds-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { parseISO } from "date-fns";
import { UploadState } from "@components/filopplasting/api/useDocumentState";
import { useQuery } from "@tanstack/react-query";
import { getOrCreateDraft } from "@generated/klage-controller/klage-controller";
import useIsMobile from "@utils/useIsMobile";
import { browserEnv } from "@config/env";

interface Props {
    fiksDigisosId: string;
    vedtakId: string;
    klageId: string;
    isLoading: boolean;
    isError: boolean;
    ikkeTilgjengelig?: boolean;
    klagefristUtlopt?: boolean;
    onTilbake: () => void;
    uploads: UploadState[];
    otherInfo: OtherInfo;
}

interface OtherInfo {
    vedtakMottatt: string;
    soknadSendt?: string | null;
    navKontor?: string | null;
}

const StegOppsummering = ({
    fiksDigisosId,
    vedtakId,
    klageId,
    isLoading,
    isError,
    ikkeTilgjengelig = false,
    klagefristUtlopt = false,
    onTilbake,
    uploads,
    otherInfo,
}: Props) => {
    const draft = useQuery({
        queryKey: ["klageUtkastOppsummering", fiksDigisosId, vedtakId, klageId],
        queryFn: async () => {
            const utkast = await getOrCreateDraft(fiksDigisosId, vedtakId);
            if (utkast.klageId !== klageId) throw new Error("Klageutkastet er endret");
            return utkast;
        },
        staleTime: 0,
        gcTime: 0,
        refetchOnMount: "always",
    });
    const t = useTranslations("KlageForm");
    const locale = useLocale();
    const localeSuffix = locale === "nb" ? "" : `/${locale}`;
    const format = useFormatter();
    const formatDate = (date: string) =>
        format.dateTime(parseISO(date), { day: "numeric", month: "long", year: "numeric" });

    const isMobile = useIsMobile();
    return (
        <VStack gap={{ xs: "space-40", md: "space-64" }}>
            <GuidePanel poster={isMobile}>{t("oppsummering.guide")}</GuidePanel>
            <FormSummary>
                <FormSummary.Header>
                    <FormSummary.Heading level="2">{t("oppsummering.tittel")}</FormSummary.Heading>
                </FormSummary.Header>
                <FormSummary.Answers>
                    <FormSummary.Answer>
                        <FormSummary.Label>{t("oppsummering.begrunnelse")}</FormSummary.Label>
                        <FormSummary.Value className="whitespace-pre-wrap">
                            {draft.data?.begrunnelse?.trim().length ? (
                                draft.data.begrunnelse
                            ) : draft.isPending ? null : (
                                <BodyShort as="span" textColor="subtle">
                                    {t("ingenBegrunnelse")}
                                </BodyShort>
                            )}
                        </FormSummary.Value>
                    </FormSummary.Answer>
                    <FormSummary.Answer>
                        <FormSummary.Label>{t("oppsummering.vedlegg")}</FormSummary.Label>
                        <FormSummary.Value>
                            {uploads.length === 0 ? (
                                <BodyShort as="span" textColor="subtle">
                                    {t("ingenVedlegg")}
                                </BodyShort>
                            ) : (
                                <ul>
                                    {uploads.map((upload) => (
                                        <li key={upload.id}>
                                            <Link
                                                rel="noopener noreferrer"
                                                target="_blank"
                                                href={`${browserEnv.NEXT_PUBLIC_BASE_PATH}/api/upload-api${upload.url}`}
                                            >
                                                {upload.finalFilename ?? upload.originalFilename}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </FormSummary.Value>
                    </FormSummary.Answer>
                    <FormSummary.Answer>
                        <FormSummary.Label>{t("oppsummering.ovrigeOpplysninger")}</FormSummary.Label>
                        <FormSummary.Value>
                            <FormSummary.Answers>
                                {otherInfo.soknadSendt && (
                                    <FormSummary.Answer>
                                        <FormSummary.Label>{t("oppsummering.soknadSendt")}</FormSummary.Label>
                                        <FormSummary.Value>{formatDate(otherInfo.soknadSendt)}</FormSummary.Value>
                                    </FormSummary.Answer>
                                )}
                                <FormSummary.Answer>
                                    <FormSummary.Label>{t("oppsummering.vedtakMottatt")}</FormSummary.Label>
                                    <FormSummary.Value>{formatDate(otherInfo.vedtakMottatt)}</FormSummary.Value>
                                </FormSummary.Answer>
                                {otherInfo.navKontor && (
                                    <FormSummary.Answer>
                                        <FormSummary.Label>{t("oppsummering.navKontor")}</FormSummary.Label>
                                        <FormSummary.Value>{otherInfo.navKontor}</FormSummary.Value>
                                    </FormSummary.Answer>
                                )}
                            </FormSummary.Answers>
                        </FormSummary.Value>
                    </FormSummary.Answer>
                </FormSummary.Answers>
            </FormSummary>
            <VStack gap="space-8">
                <HStack gap="space-16">
                    <Button
                        onClick={onTilbake}
                        type="button"
                        className="mb-4"
                        variant="secondary"
                        disabled={isLoading}
                        icon={<ArrowLeftIcon aria-hidden />}
                        iconPosition="left"
                    >
                        {t("tilbakeKnapp")}
                    </Button>
                    <Button
                        loading={isLoading}
                        disabled={!draft.isSuccess}
                        type="submit"
                        className="mb-4"
                        icon={<PaperplaneIcon aria-hidden />}
                        iconPosition="right"
                    >
                        {t("sendKlage")}
                    </Button>
                </HStack>
                {ikkeTilgjengelig && (
                    <LocalAlert status="warning">
                        <LocalAlert.Header>
                            <LocalAlert.Title as="h2">{t("ikkeTilgjengelig")}</LocalAlert.Title>
                        </LocalAlert.Header>
                    </LocalAlert>
                )}
                {klagefristUtlopt && (
                    <LocalAlert status="warning">
                        <LocalAlert.Header>
                            <LocalAlert.Title as="h2">{t("klagefristUtlopt.tittel")}</LocalAlert.Title>
                        </LocalAlert.Header>
                        <LocalAlert.Content>
                            {t.rich("klagefristUtlopt.beskrivelse", {
                                navKontorLenke: (chunks) => (
                                    <Link href={`https://www.nav.no/finn-nav-kontor${localeSuffix}`} inlineText>
                                        {chunks}
                                    </Link>
                                ),
                                klagerettigheterLenke: (chunks) => (
                                    <Link href={`https://www.nav.no/klagerettigheter${localeSuffix}`} inlineText>
                                        {chunks}
                                    </Link>
                                ),
                            })}
                        </LocalAlert.Content>
                    </LocalAlert>
                )}
                {(isError || draft.isError) && (
                    <LocalAlert status="error">
                        <LocalAlert.Header>
                            <LocalAlert.Title as="h2">{t("sendingFeilet")}</LocalAlert.Title>
                        </LocalAlert.Header>
                    </LocalAlert>
                )}
            </VStack>
        </VStack>
    );
};

export default StegOppsummering;
