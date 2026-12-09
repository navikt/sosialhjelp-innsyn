import { useState } from "react";
import { useDebounce } from "react-use";
import { useQueryClient } from "@tanstack/react-query";
import { logger } from "@navikt/next-logger";
import { useUpdateBegrunnelse } from "@generated/klage-controller/klage-controller";
import { MAX_LEN_BACKGROUND } from "../_consts/consts";

const DEBOUNCE_MS = 2000;

const parseDato = (verdi?: string | null): Date | null => {
    if (!verdi) return null;
    const dato = new Date(verdi);
    return Number.isNaN(dato.getTime()) ? null : dato;
};

interface Options {
    fiksDigisosId: string;
    klageId: string;
    vedtakId: string;
    initialTekst: string;
    initialSistLagret?: string | null;
    tekst: string;
}

export const useBegrunnelseAutosave = ({
    fiksDigisosId,
    klageId,
    vedtakId,
    initialTekst,
    initialSistLagret,
    tekst,
}: Options) => {
    const [lagret, setLagret] = useState(initialTekst);
    const [sistLagret, setSistLagret] = useState<Date | null>(() => parseDato(initialSistLagret));
    const [lagringFeilet, setLagringFeilet] = useState(false);
    const queryClient = useQueryClient();
    const mutationKey = ["begrunnelseAutosave", fiksDigisosId, klageId];
    const scope = { id: JSON.stringify(mutationKey) };
    const { mutateAsync } = useUpdateBegrunnelse({
        mutation: { mutationKey, scope },
    });

    const lagre = async () => {
        if (tekst.length > MAX_LEN_BACKGROUND) throw new Error("Begrunnelsen er for lang");
        if (tekst === lagret && !queryClient.isMutating({ mutationKey, exact: true })) return;

        const oppdatert = await mutateAsync({ fiksDigisosId, klageId, data: { klageId, vedtakId, tekst } });
        setLagret(tekst);
        setSistLagret(parseDato(oppdatert));
    };

    const [, avbryt] = useDebounce(
        () => {
            lagre().catch((error) => logger.warn(`Lagring av klageutkast feilet: ${error}`));
        },
        DEBOUNCE_MS,
        [tekst]
    );

    const flush = async () => {
        avbryt();
        try {
            await lagre();
            setLagringFeilet(false);
            return true;
        } catch {
            logger.error("Lagring av klageutkast feilet");
            setLagringFeilet(true);
            return false;
        }
    };

    return { flush, avbryt, scope, lagringFeilet, sistLagret };
};
