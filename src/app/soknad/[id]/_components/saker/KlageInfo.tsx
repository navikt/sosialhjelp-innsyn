import { Link as AkselLink, BodyLong, VStack } from "@navikt/ds-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { useParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { KlageRef, KlageUtkastRef } from "@generated/model";
import DigisosLinkCard from "@components/statusCard/DigisosLinkCard";
import useKlageEnabled from "@hooks/useKlageEnabled";
import { addWeeks, endOfDay, isAfter, parseISO } from "date-fns";
import { tz } from "@date-fns/tz";
import { ReactNode } from "react";
import { erEttersendelsesfristUtlopt, getEttersendelsesfrist } from "@utils/ettersendelsesfrist";
import {
    getGetDraftsQueryKey,
    getHentKlagerQueryKey,
    useCreateDraft,
} from "@generated/klage-controller/klage-controller";
import { FetchError } from "../../../../../custom-fetch";

interface Props {
    vedtakId: string;
    vedtaksdato: string;
    kanKlage: boolean;
    innsendtKlage?: KlageRef;
    utkast?: KlageUtkastRef;
}

const KlageInfo = ({ vedtakId, vedtaksdato, kanKlage, innsendtKlage, utkast }: Props) => {
    const { id: fiksDigisosId } = useParams<{ id: string }>();
    const router = useRouter();
    const queryClient = useQueryClient();
    const createDraft = useCreateDraft({
        mutation: {
            onSuccess: async ({ klageId }) => {
                await queryClient.invalidateQueries({ queryKey: getGetDraftsQueryKey(fiksDigisosId) });
                router.push(`/klage/opprett/${fiksDigisosId}/${vedtakId}/${klageId}`);
            },
            onError: async (error) => {
                const finnesAllerede =
                    error instanceof FetchError &&
                    error.status === 400 &&
                    (error.responseBody as { type?: string } | undefined)?.type === "klage_ikke_tilgjengelig";
                if (finnesAllerede) {
                    await Promise.all([
                        queryClient.invalidateQueries({ queryKey: getGetDraftsQueryKey(fiksDigisosId) }),
                        queryClient.invalidateQueries({ queryKey: getHentKlagerQueryKey(fiksDigisosId) }),
                    ]);
                }
            },
        },
    });

    const t = useTranslations("KlageInfo");
    const locale = useLocale();
    const localeSuffix = locale === "nb" ? "" : `/${locale}`;
    const now = useNow({ updateInterval: 60_000 });
    const format = useFormatter();
    const klageEnabled = useKlageEnabled(fiksDigisosId);

    if (innsendtKlage) {
        const { timestampSendt } = innsendtKlage;
        const fristUtlopt = timestampSendt != null && erEttersendelsesfristUtlopt(timestampSendt);
        const description =
            !fristUtlopt && timestampSendt != null
                ? t.rich("ettersendelsefrist", {
                      dato: format.dateTime(getEttersendelsesfrist(timestampSendt), {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          timeZone: "Europe/Oslo",
                      }),
                      strong: (chunks) => <b>{chunks}</b>,
                  })
                : undefined;

        return (
            <VStack gap="space-16">
                <BodyLong>{t("duHarKlaget")}</BodyLong>
                <DigisosLinkCard
                    href={`/klage/status/${fiksDigisosId}/${innsendtKlage.klageId}`}
                    dataColor="accent"
                    description={description}
                >
                    {t(fristUtlopt ? "seKlagen" : "ettersendKnapp")}
                </DigisosLinkCard>
            </VStack>
        );
    }

    if (klageEnabled && kanKlage) {
        const klagefrist = addWeeks(parseISO(vedtaksdato, { in: tz("Europe/Oslo") }), 4);

        if (isAfter(now, endOfDay(klagefrist))) {
            return (
                <BodyLong>
                    {t.rich("klagefristUtlopt", {
                        navKontorLenke: (chunks) => (
                            <AkselLink href={`https://www.nav.no/finn-nav-kontor${localeSuffix}`} inlineText>
                                {chunks}
                            </AkselLink>
                        ),
                        klagerettigheterLenke: (chunks) => (
                            <AkselLink href={`https://www.nav.no/klagerettigheter${localeSuffix}`} inlineText>
                                {chunks}
                            </AkselLink>
                        ),
                    })}
                </BodyLong>
            );
        }

        const klagefristBeskrivelse = t.rich("klagefrist", {
            dato: format.dateTime(klagefrist, {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                timeZone: "Europe/Oslo",
            }),
            strong: (chunks) => <b>{chunks}</b>,
        });

        return (
            <VStack gap="space-16">
                <BodyLong>
                    {t.rich("beskrivelse", {
                        klageinfo: KlageInfoLenke,
                    })}
                </BodyLong>
                {utkast ? (
                    <DigisosLinkCard
                        href={`/klage/opprett/${fiksDigisosId}/${vedtakId}/${utkast.klageId}`}
                        dataColor="accent"
                        description={klagefristBeskrivelse}
                    >
                        {t("fortsettKlage")}
                    </DigisosLinkCard>
                ) : (
                    <>
                        <DigisosLinkCard
                            dataColor="accent"
                            description={klagefristBeskrivelse}
                            loading={createDraft.isPending}
                            onClick={() => createDraft.mutate({ fiksDigisosId, vedtakId })}
                        >
                            {t("klageKnapp")}
                        </DigisosLinkCard>
                        {createDraft.isError && <BodyLong role="alert">{t("opprettFeilet")}</BodyLong>}
                    </>
                )}
            </VStack>
        );
    }

    return (
        <BodyLong>
            {t.rich("papirklage.beskrivelse", {
                klageinfo: KlageInfoLenke,
            })}
        </BodyLong>
    );
};

const KlageInfoLenke = (chunks: ReactNode) => (
    <AkselLink href="https://www.nav.no/okonomisk-sosialhjelp#klage" inlineText>
        {chunks}
    </AkselLink>
);

export default KlageInfo;
