"use client";

import { createContext, useContext, type PropsWithChildren } from "react";
import type { FilUrl } from "@generated/model";
import type { useKlageVedlegg } from "../_hooks/useKlageVedlegg";

export interface KlageFormContextValue {
    fiksDigisosId: string;
    vedtakId: string;
    klageId: string;
    vedtaksbrev?: FilUrl;
    vedtakMottatt: string;
    soknadSendt?: string | null;
    navKontor?: string | null;
    vedlegg: ReturnType<typeof useKlageVedlegg>;
    harInnhold: boolean;
    kanSlette: boolean;
    sistLagret: Date | null;
    lagringFeilet: boolean;
    avbryter: boolean;
    isSending: boolean;
    sendingFeilet: boolean;
    ikkeTilgjengelig: boolean;
    klagefristUtlopt: boolean;
    onAvbryt: () => void;
    onGaVidere: () => void;
    onTilbake: () => void;
    onForkastKlage: () => void;
}

const KlageFormContext = createContext<KlageFormContextValue | null>(null);

export const KlageFormProvider = ({ value, children }: PropsWithChildren<{ value: KlageFormContextValue }>) => (
    <KlageFormContext.Provider value={value}>{children}</KlageFormContext.Provider>
);

export const useKlageFormContext = () => {
    const context = useContext(KlageFormContext);
    if (!context) throw new Error("useKlageFormContext must be used within KlageFormProvider");
    return context;
};
