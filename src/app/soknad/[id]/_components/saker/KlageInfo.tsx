import { Link as AkselLink, BodyLong, VStack } from "@navikt/ds-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { KlageRef } from "@generated/model";
import DigisosLinkCard from "@components/statusCard/DigisosLinkCard";
import useKlageEnabled from "@hooks/useKlageEnabled";
import { addWeeks, endOfDay, isAfter, parseISO } from "date-fns";
import { tz } from "@date-fns/tz";
import { ReactNode } from "react";
import { erEttersendelsesfristUtlopt, getEttersendelsesfrist } from "@utils/ettersendelsesfrist";

interface Props {
    vedtakId: string;
    vedtaksdato: string;
    kanKlage: boolean;
    innsendtKlage?: KlageRef;
}

const KlageInfo = ({ vedtakId, vedtaksdato, kanKlage, innsendtKlage }: Props) => {
    const { id: fiksDigisosId } = useParams<{ id: string }>();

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
                <DigisosLinkCard
                    href={`/klage/opprett/${fiksDigisosId}/${vedtakId}`}
                    prefetch={false}
                    dataColor="accent"
                    description={klagefristBeskrivelse}
                >
                    {t("klageKnapp")}
                </DigisosLinkCard>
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
