"use client";

import { ArrowLeftIcon, PaperplaneIcon } from "@navikt/aksel-icons";
import { BodyShort, Button, FormSummary, GuidePanel, HStack, Link, LocalAlert, VStack } from "@navikt/ds-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { parseISO } from "date-fns";
import { useGetDraftSuspense } from "@generated/klage-controller/klage-controller";
import NextLink from "next/link";
import useIsMobile from "@utils/useIsMobile";
import { browserEnv } from "@config/env";
import { useKlageVedlegg } from "../../../../../opprett/[id]/[vedtakId]/_hooks/useKlageVedlegg";
import { useSendDraftMutation } from "../_hooks/useSendDraftMutation";

interface Props {
    fiksDigisosId: string;
    vedtakId: string;
    klageId: string;
    navKontor?: string | null;
    soknadSendt?: string | null;
    vedtakMottatt: string;
}

const KlageOppsummering = ({ fiksDigisosId, vedtakId, klageId, navKontor, soknadSendt, vedtakMottatt }: Props) => {
    const { data, isError: utkastFeilet } = useGetDraftSuspense(fiksDigisosId, vedtakId);
    const utkast = data?.klageId === klageId ? data : null;
    const vedlegg = useKlageVedlegg(utkast?.klageId);
    const { send, isPending, isError, ikkeTilgjengelig, klagefristUtlopt, ugyldigInnhold, kanIkkePaklages } =
        useSendDraftMutation({ fiksDigisosId, vedtakId, klageId });
    const redigerUrl = `/klage/opprett/${fiksDigisosId}/${vedtakId}`;
    const filer = vedlegg.completeUploads.flatMap(({ id, url, finalFilename, originalFilename }) =>
        url
            ? [
                  {
                      id,
                      url: `${browserEnv.NEXT_PUBLIC_BASE_PATH}/api/upload-api${url}`,
                      filnavn: finalFilename ?? originalFilename,
                  },
              ]
            : []
    );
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
                            {utkast?.begrunnelse?.trim().length ? (
                                utkast.begrunnelse
                            ) : (
                                <BodyShort as="span" textColor="subtle">
                                    {t("ingenBegrunnelse")}
                                </BodyShort>
                            )}
                        </FormSummary.Value>
                    </FormSummary.Answer>
                    <FormSummary.Answer>
                        <FormSummary.Label>{t("oppsummering.vedlegg")}</FormSummary.Label>
                        <FormSummary.Value>
                            {filer.length === 0 ? (
                                <BodyShort as="span" textColor="subtle">
                                    {t("ingenVedlegg")}
                                </BodyShort>
                            ) : (
                                <ul>
                                    {filer.map(({ id, url, filnavn }) => (
                                        <li key={id}>
                                            <Link rel="noopener noreferrer" target="_blank" href={url}>
                                                {filnavn}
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
                                {soknadSendt && (
                                    <FormSummary.Answer>
                                        <FormSummary.Label>{t("oppsummering.soknadSendt")}</FormSummary.Label>
                                        <FormSummary.Value>{formatDate(soknadSendt)}</FormSummary.Value>
                                    </FormSummary.Answer>
                                )}
                                <FormSummary.Answer>
                                    <FormSummary.Label>{t("oppsummering.vedtakMottatt")}</FormSummary.Label>
                                    <FormSummary.Value>{formatDate(vedtakMottatt)}</FormSummary.Value>
                                </FormSummary.Answer>
                                {navKontor && (
                                    <FormSummary.Answer>
                                        <FormSummary.Label>{t("oppsummering.navKontor")}</FormSummary.Label>
                                        <FormSummary.Value>{navKontor}</FormSummary.Value>
                                    </FormSummary.Answer>
                                )}
                            </FormSummary.Answers>
                        </FormSummary.Value>
                    </FormSummary.Answer>
                </FormSummary.Answers>
            </FormSummary>
            <VStack gap="space-8">
                <HStack gap="space-16">
                    <Link
                        as={NextLink}
                        href={redigerUrl}
                        aria-disabled={isPending}
                        onClick={(event) => {
                            if (isPending) event.preventDefault();
                        }}
                    >
                        <ArrowLeftIcon aria-hidden />
                        {t("tilbakeKnapp")}
                    </Link>
                    <Button
                        loading={isPending}
                        disabled={
                            isPending ||
                            !utkast ||
                            utkastFeilet ||
                            !vedlegg.vedleggKlare ||
                            (!utkast.begrunnelse?.trim() && !filer.length)
                        }
                        type="button"
                        onClick={send}
                        icon={<PaperplaneIcon aria-hidden />}
                        iconPosition="right"
                    >
                        {t("sendKlage")}
                    </Button>
                </HStack>
                {(ikkeTilgjengelig || kanIkkePaklages) && (
                    <LocalAlert status="warning">
                        <LocalAlert.Header>
                            <LocalAlert.Title as="h2">
                                {t(kanIkkePaklages ? "kanIkkePaklages" : "ikkeTilgjengelig")}
                            </LocalAlert.Title>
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
                {(!vedlegg.vedleggKlare || ugyldigInnhold) && (
                    <LocalAlert status="warning">
                        <LocalAlert.Header>
                            <LocalAlert.Title as="h2">
                                {t(
                                    ugyldigInnhold
                                        ? "ugyldigInnhold"
                                        : vedlegg.vedleggHarFeil
                                          ? "vedleggHarFeil"
                                          : "vedleggLaster"
                                )}
                            </LocalAlert.Title>
                        </LocalAlert.Header>
                    </LocalAlert>
                )}
                {(isError || utkastFeilet || !utkast) && (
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

export default KlageOppsummering;
