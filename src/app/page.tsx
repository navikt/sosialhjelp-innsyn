import { Bleed, Heading, Show, Stack, VStack } from "@navikt/ds-react";
import { getTranslations } from "next-intl/server";
import { Metadata } from "next";
import OkonomiskSosialhjelpIcon from "@components/ikoner/OkonomiskSosialhjelp";
import ClientBreadcrumbs from "@components/breadcrumbs/ClientBreadcrumbs";
import Snarveier from "@components/snarveier/Snarveier";

import KommendeUtbetalinger from "./_components/utbetalinger/KommendeUtbetalinger";
import LandingssideSnarveier from "./_components/snarveier/LandingssideSnarveier";
import Soknader from "@components/soknader/Soknader";

const Page = async () => {
    const t = await getTranslations("Landingsside");
    return (
        <>
            <ClientBreadcrumbs />
            <VStack gap={{ xs: "space-48", md: "space-80" }}>
                <Bleed marginInline={{ lg: "space-96 space-0" }} asChild>
                    <Stack
                        gap={{ sm: "space-16", lg: "space-32" }}
                        direction={{ sm: "row-reverse", lg: "row" }}
                        justify={{ sm: "space-between", lg: "start" }}
                        wrap={false}
                    >
                        <Show above="sm">
                            <OkonomiskSosialhjelpIcon aria-hidden />
                        </Show>
                        <Heading size="xlarge" level="1">
                            {t("tittel")}
                        </Heading>
                    </Stack>
                </Bleed>
                <KommendeUtbetalinger />
                <Soknader hideInactive />
                <Snarveier>
                    <LandingssideSnarveier />
                </Snarveier>
            </VStack>
        </>
    );
};

export const generateMetadata = async (): Promise<Metadata> => {
    const t = await getTranslations("Landingsside");
    return {
        title: t("tittel"),
    };
};

export default Page;
