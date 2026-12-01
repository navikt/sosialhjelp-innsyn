import { Heading, VStack } from "@navikt/ds-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import React from "react";
import { isKlageTilgjengelig } from "../../../../_utils/isKlageTilgjengelig";
import ClientBreadcrumbs from "@components/breadcrumbs/ClientBreadcrumbs";
import { hentSakForVedtak } from "@generated/ssr/sak-controller/sak-controller";

import KlageForm from "../_components/KlageForm";
import { getDraft, hentKlageForVedtak } from "@generated/ssr";
import type { KlageUtkastDto } from "@generated/model";

const Page = async ({ params }: { params: Promise<{ id: string; vedtakId: string; klageId: string }> }) => {
    const { id: fiksDigisosId, vedtakId, klageId } = await params;
    if (!(await isKlageTilgjengelig(fiksDigisosId))) {
        redirect(`/soknad/${fiksDigisosId}`);
    }

    let eksisterendeKlageId: string | undefined;
    try {
        const klage = await hentKlageForVedtak(fiksDigisosId, vedtakId);
        eksisterendeKlageId = klage.klageId;
    } catch (_: unknown) {
        // NOOP: Ignorer feilen
    }
    if (eksisterendeKlageId) {
        redirect(`/klage/status/${fiksDigisosId}/${eksisterendeKlageId}`);
    }

    let utkast: KlageUtkastDto | undefined;
    try {
        utkast = await getDraft(fiksDigisosId, klageId);
    } catch (_: unknown) {
        // NOOP: Utkast finnes ikke eller kunne ikke hentes
    }
    if (!utkast || utkast.vedtakId !== vedtakId) {
        redirect(`/soknad/${fiksDigisosId}`);
    }

    const t = await getTranslations("OpprettKlagePage");
    const tCrumbs = await getTranslations("StatusPage.breadcrumbs");

    const sak = await hentSakForVedtak(fiksDigisosId, vedtakId);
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
                    klageId={klageId}
                    initialBegrunnelse={utkast.begrunnelse ?? ""}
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
