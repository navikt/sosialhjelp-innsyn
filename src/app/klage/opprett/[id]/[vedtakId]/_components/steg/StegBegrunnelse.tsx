"use client";

import { ArrowRightIcon, FilePdfIcon, TrashIcon } from "@navikt/aksel-icons";
import {
    BodyShort,
    Button,
    HStack,
    InlineMessage,
    Label,
    LocalAlert,
    Provider,
    Textarea,
    VStack,
} from "@navikt/ds-react";
import { en, nb, nn } from "@navikt/ds-react/locales";
import { useLocale, useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import { format, parseISO } from "date-fns";

import type { FormValues } from "../KlageForm";
import { useKlageFormContext } from "../KlageFormContext";
import DigisosLinkCard from "@components/statusCard/DigisosLinkCard";
import FileSelectNew from "@components/filopplasting/FileSelectNew";
import { MAX_LEN_BACKGROUND } from "../../_consts/consts";

const akselLocales = { nb, nn, en };

const VedtaksbrevCard = () => {
    const { vedtaksbrev, vedtakMottatt } = useKlageFormContext();
    const t = useTranslations("KlageForm");
    if (!vedtaksbrev) return null;

    return (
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
    );
};

const BegrunnelseFelt = () => {
    const { vedtakId, avbryter } = useKlageFormContext();
    const t = useTranslations("KlageForm");
    const locale = useLocale();
    const { control } = useFormContext<FormValues>();
    const {
        field,
        fieldState: { error },
    } = useController({ control, name: "background" });

    return (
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
                id={"klageTextarea" + vedtakId}
                resize
                maxLength={MAX_LEN_BACKGROUND}
                label={t("bakgrunn.label")}
                description={t("bakgrunn.beskrivelse", { maksLengde: MAX_LEN_BACKGROUND })}
                error={error?.message && t(error.message, { maksLengde: MAX_LEN_BACKGROUND })}
                {...field}
                disabled={avbryter}
                value={field.value ?? ""}
            />
        </Provider>
    );
};

const BegrunnelseVedlegg = () => {
    const { klageId, vedlegg, avbryter } = useKlageFormContext();
    const t = useTranslations("KlageForm");

    return (
        <FileSelectNew
            target={{ type: "klage", klageId, navEksternRefId: klageId }}
            docState={vedlegg.state}
            contextId={klageId}
            onUploadsAdded={vedlegg.addUploads}
            onUploadRemoved={vedlegg.removeUpload}
            filesLabel={t("filOpplasting.vedlegg", { count: vedlegg.state.uploads?.length ?? 0 })}
            label={t("filOpplasting.label")}
            description={t("filOpplasting.beskrivelse")}
            isPending={avbryter}
        />
    );
};

const BegrunnelseHandlinger = () => {
    const {
        vedlegg: { vedleggHarFeil, alleVedleggLastetOpp, vedleggLaster },
        harInnhold,
        sistLagret,
        avbryter,
        kanSlette,
        lagringFeilet,
        onAvbryt,
        onGaVidere,
        onForkastKlage,
    } = useKlageFormContext();
    const t = useTranslations("KlageForm");
    const beskjed = vedleggHarFeil
        ? "vedleggHarFeil"
        : !alleVedleggLastetOpp
          ? "vedleggLaster"
          : !harInnhold
            ? "manglerInnhold"
            : undefined;

    return (
        <VStack gap="space-16" align="start">
            {beskjed && (
                <InlineMessage id="klage-kan-ikke-ga-videre" status={vedleggHarFeil ? "warning" : "info"} role="status">
                    {t(beskjed)}
                </InlineMessage>
            )}
            {harInnhold && sistLagret && (
                <BodyShort size="small" textColor="subtle">
                    {t("sistLagret", { dato: format(sistLagret, "dd.MM.yyyy"), tid: format(sistLagret, "HH:mm") })}
                </BodyShort>
            )}
            <HStack gap="space-16">
                <Button
                    onClick={onAvbryt}
                    type="button"
                    variant="secondary"
                    loading={avbryter}
                    disabled={vedleggLaster}
                >
                    {t("forkastKlageKnapp")}
                </Button>
                <Button
                    type="button"
                    onClick={onGaVidere}
                    disabled={avbryter || !harInnhold || !alleVedleggLastetOpp || vedleggHarFeil}
                    aria-describedby={beskjed ? "klage-kan-ikke-ga-videre" : undefined}
                    icon={<ArrowRightIcon aria-hidden />}
                    iconPosition="right"
                >
                    {t("gaVidereKnapp")}
                </Button>
            </HStack>
            <Button
                type="button"
                variant="tertiary"
                data-color="danger"
                icon={<TrashIcon aria-hidden />}
                disabled={avbryter || vedleggLaster || !kanSlette}
                onClick={onForkastKlage}
            >
                {t("slettKlageKnapp")}
            </Button>
            {lagringFeilet && (
                <LocalAlert status="error">
                    <LocalAlert.Header>
                        <LocalAlert.Title as="h2">{t("lagringFeilet")}</LocalAlert.Title>
                    </LocalAlert.Header>
                </LocalAlert>
            )}
        </VStack>
    );
};

const StegBegrunnelse = () => (
    <VStack gap="space-56">
        <VedtaksbrevCard />
        <BegrunnelseFelt />
        <BegrunnelseVedlegg />
        <BegrunnelseHandlinger />
    </VStack>
);

export default StegBegrunnelse;
