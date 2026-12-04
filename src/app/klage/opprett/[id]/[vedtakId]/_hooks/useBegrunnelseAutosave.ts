import { useCallback, useEffect, useRef } from "react";
import { logger } from "@navikt/next-logger";
import { useUpdateBegrunnelse } from "@generated/klage-controller/klage-controller";
import { MAX_LEN_BACKGROUND } from "../_consts/consts";

const DEBOUNCE_MS = 1000;

interface Options {
    fiksDigisosId: string;
    klageId: string;
    vedtakId: string;
    initialTekst: string;
}

export const useBegrunnelseAutosave = ({ fiksDigisosId, klageId, vedtakId, initialTekst }: Options) => {
    const lagret = useRef(initialTekst);
    const ventende = useRef<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const { mutateAsync } = useUpdateBegrunnelse();

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        const tekst = ventende.current;
        ventende.current = null;
        if (tekst === null || tekst === lagret.current) return;

        try {
            await mutateAsync({ fiksDigisosId, klageId, data: { klageId, vedtakId, tekst } });
            lagret.current = tekst;
        } catch (error) {
            ventende.current ??= tekst;
            throw error;
        }
    }, [mutateAsync, fiksDigisosId, klageId, vedtakId]);

    const onChange = useCallback(
        (tekst: string | null | undefined) => {
            const verdi = tekst ?? "";
            if (verdi.length > MAX_LEN_BACKGROUND) return;
            ventende.current = verdi;
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                flush().catch((error) => logger.warn(`Lagring av klageutkast feilet: ${error}`));
            }, DEBOUNCE_MS);
        },
        [flush]
    );

    const avbryt = useCallback(() => {
        clearTimeout(timer.current);
        ventende.current = null;
    }, []);

    useEffect(
        () => () => {
            flush().catch((error) => logger.warn(`Lagring av klageutkast feilet: ${error}`));
        },
        [flush]
    );

    return { onChange, flush, avbryt };
};
