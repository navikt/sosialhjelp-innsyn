import { Heading, VStack } from "@navikt/ds-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import ClientBreadcrumbs from "@components/breadcrumbs/ClientBreadcrumbs";
import { AuthenticatedFetchError } from "@api/ssr/authenticatedFetch";
import { getOrCreateDraft, hentKlageForVedtak } from "@generated/ssr";
import { hentSakForVedtak } from "@generated/ssr/sak-controller/sak-controller";
import { isKlageTilgjengelig } from "../../../_utils/isKlageTilgjengelig";
import KlageForm from "./_components/KlageForm";

const Page = async ({ params }: { params: Promise<{ id: string; vedtakId: string }> }) => {
    const { id: fiksDigisosId, vedtakId } = await params;
    if (!(await isKlageTilgjengelig(fiksDigisosId))) {
        redirect(`/soknad/${fiksDigisosId}`);
    }

    let eksisterendeKlageId: string | undefined;
    try {
        const klage = await hentKlageForVedtak(fiksDigisosId, vedtakId);
        eksisterendeKlageId = klage.klageId;
    } catch (error) {
        if (!(error instanceof AuthenticatedFetchError && error.status === 404)) throw error;
    }
    if (eksisterendeKlageId) {
        redirect(`/klage/status/${fiksDigisosId}/${eksisterendeKlageId}`);
    }

    const [utkast, sak, t, tCrumbs] = await Promise.all([
        getOrCreateDraft(fiksDigisosId, vedtakId),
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
                <KlageForm
                    fiksDigisosId={fiksDigisosId}
                    vedtakId={vedtakId}
                    klageId={utkast.klageId}
                    initialBegrunnelse={utkast.begrunnelse ?? ""}
                    initialSistLagret={utkast.sistOppdatert}
                    vedtaksbrev={sak.vedtaksBrev}
                    vedtakMottatt={sak.vedtaksdato}
                    soknadSendt={sak.soknadSendtDato}
                    navKontor={sak.navEnhetNavn}
                />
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
