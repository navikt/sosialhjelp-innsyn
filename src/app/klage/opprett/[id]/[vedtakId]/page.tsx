import { Heading, VStack } from "@navikt/ds-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import ClientBreadcrumbs from "@components/breadcrumbs/ClientBreadcrumbs";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "@api/queryClient";
import { prefetchGetDraftQuery } from "@generated/ssr";
import { hentSakForVedtak } from "@generated/ssr/sak-controller/sak-controller";
import { hentSendtKlage } from "../../../_utils/hentSendtKlage";
import { isKlageTilgjengelig } from "../../../_utils/isKlageTilgjengelig";
import KlageForm from "./_components/KlageForm";
import { Suspense } from "react";

const Page = async ({ params }: { params: Promise<{ id: string; vedtakId: string }> }) => {
    const { id: fiksDigisosId, vedtakId } = await params;
    const [sendtKlage, tilgjengelig] = await Promise.all([
        hentSendtKlage(fiksDigisosId, vedtakId),
        isKlageTilgjengelig(fiksDigisosId),
    ]);
    if (sendtKlage) redirect(`/klage/kvittering/${fiksDigisosId}/${sendtKlage.klageId}`);
    if (!tilgjengelig) redirect(`/soknad/${fiksDigisosId}`);

    const queryClient = getQueryClient();
    prefetchGetDraftQuery(queryClient, fiksDigisosId, vedtakId);
    const [sak, t, tCrumbs] = await Promise.all([
        hentSakForVedtak(fiksDigisosId, vedtakId),
        getTranslations("OpprettKlagePage"),
        getTranslations("StatusPage.breadcrumbs"),
    ]);

    return (
        <>
            <ClientBreadcrumbs
                dynamicBreadcrumbs={[
                    { title: tCrumbs("soknader"), url: "/sosialhjelp/innsyn/soknader" },
                    { title: tCrumbs("soknad"), url: `/sosialhjelp/innsyn/soknad/${fiksDigisosId}` },
                    { title: tCrumbs("klageskjema") },
                ]}
            />
            <VStack gap={{ xs: "space-40", md: "space-64" }}>
                <Heading size="xlarge" level="1">
                    {t("tittel")}
                </Heading>
                <Suspense>
                    <HydrationBoundary state={dehydrate(queryClient)}>
                        <KlageForm
                            key={`${fiksDigisosId}/${vedtakId}`}
                            fiksDigisosId={fiksDigisosId}
                            vedtakId={vedtakId}
                            vedtaksbrev={sak.vedtaksBrev}
                            vedtakMottatt={sak.vedtaksdato}
                        />
                    </HydrationBoundary>
                </Suspense>
            </VStack>
        </>
    );
};

export const generateMetadata = async () => {
    const t = await getTranslations("OpprettKlagePage");
    return {
        title: t("tittel"),
        description: t("beskrivelse"),
    };
};

export default Page;
