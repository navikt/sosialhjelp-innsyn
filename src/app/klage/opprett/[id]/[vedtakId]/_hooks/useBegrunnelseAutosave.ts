import { useCallback, useEffect, useRef } from "react";
import { logger } from "@navikt/next-logger";
import { updateBegrunnelse } from "@generated/klage-controller/klage-controller";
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
    const pagaende = useRef<Promise<unknown>>(Promise.resolve());

    const send = useCallback(
        async (tekst: string, keepalive: boolean) => {
            await updateBegrunnelse(
                fiksDigisosId,
                klageId,
                { klageId, vedtakId, tekst },
                keepalive ? { keepalive: true } : undefined
            );
            lagret.current = tekst;
        },
        [fiksDigisosId, klageId, vedtakId]
    );

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        await pagaende.current.catch(() => undefined);
        const tekst = ventende.current;
        ventende.current = null;
        if (tekst === null || tekst === lagret.current) return;

        const forsok = send(tekst, false);
        pagaende.current = forsok;
        try {
            await forsok;
        } catch (error) {
            ventende.current ??= tekst;
            throw error;
        }
    }, [send]);

    const onChange = useCallback(
        (tekst: string | null | undefined) => {
            const verdi = tekst ?? "";
            if (verdi.length > MAX_LEN_BACKGROUND) return;
            if (verdi === lagret.current && ventende.current === null) return;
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

    useEffect(() => {
        const lagreVedLukking = () => {
            clearTimeout(timer.current);
            const tekst = ventende.current;
            ventende.current = null;
            if (tekst === null || tekst === lagret.current) return;
            send(tekst, true).catch((error) => logger.warn(`Lagring av klageutkast feilet: ${error}`));
        };
        window.addEventListener("pagehide", lagreVedLukking);
        return () => {
            window.removeEventListener("pagehide", lagreVedLukking);
            lagreVedLukking();
        };
    }, [send]);

    return { onChange, flush, avbryt };
};
