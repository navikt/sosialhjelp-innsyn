import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { Heading, VStack } from "@navikt/ds-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import ClientBreadcrumbs from "@components/breadcrumbs/ClientBreadcrumbs";
import type { KlageUtkastDto } from "@generated/model";
import { getQueryClient } from "@api/queryClient";
import { getGetDraftQueryKey, prefetchGetDraftQuery } from "@generated/ssr";
import { hentSakForVedtak } from "@generated/ssr/sak-controller/sak-controller";
import { hentSendtKlage } from "../../../../_utils/hentSendtKlage";
import KlageOppsummering from "./_components/KlageOppsummering";

const Page = async ({ params }: { params: Promise<{ id: string; vedtakId: string; klageId: string }> }) => {
    const { id, vedtakId, klageId } = await params;
    const sendtKlage = await hentSendtKlage(id, vedtakId);
    if (sendtKlage) redirect(`/klage/kvittering/${id}/${sendtKlage.klageId}`);

    const queryClient = getQueryClient();
    const [, sak, t, tCrumbs, tOppsummering] = await Promise.all([
        prefetchGetDraftQuery(queryClient, id, vedtakId),
        hentSakForVedtak(id, vedtakId),
        getTranslations("OpprettKlagePage"),
        getTranslations("StatusPage.breadcrumbs"),
        getTranslations("KlageForm.oppsummering"),
    ]);
    const utkast = queryClient.getQueryData<KlageUtkastDto | null>(getGetDraftQueryKey(id, vedtakId));
    if (utkast?.klageId !== klageId) redirect(`/klage/opprett/${id}/${vedtakId}`);

    return (
        <>
            <ClientBreadcrumbs
                dynamicBreadcrumbs={[
                    { title: tCrumbs("soknader"), url: "/sosialhjelp/innsyn/soknader" },
                    { title: tCrumbs("soknad"), url: `/sosialhjelp/innsyn/soknad/${id}` },
                    { title: tCrumbs("klageskjema"), url: `/sosialhjelp/innsyn/klage/opprett/${id}/${vedtakId}` },
                    { title: tOppsummering("tittel") },
                ]}
            />
            <VStack gap={{ xs: "space-40", md: "space-64" }}>
                <Heading size="xlarge" level="1">
                    {t("tittel")}
                </Heading>
                <HydrationBoundary state={dehydrate(queryClient)}>
                    <KlageOppsummering
                        fiksDigisosId={id}
                        vedtakId={vedtakId}
                        klageId={klageId}
                        vedtakMottatt={sak.vedtaksdato}
                        soknadSendt={sak.soknadSendtDato}
                        navKontor={sak.navEnhetNavn}
                    />
                </HydrationBoundary>
            </VStack>
        </>
    );
};

export const generateMetadata = async () => {
    const t = await getTranslations("KlageForm");
    return { title: t("oppsummering.tittel") };
};

export default Page;
