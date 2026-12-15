import { QueryClient } from "@tanstack/react-query";
import { getGetDraftsQueryKey, getHentKlagerQueryKey } from "@generated/klage-controller/klage-controller";
import { getGetSaksDetaljerQueryKey } from "@generated/saks-oversikt-controller/saks-oversikt-controller";
import { getHentSaksStatuserQueryKey } from "@generated/saks-status-controller/saks-status-controller";

export const invaliderKlageoversikt = (queryClient: QueryClient, fiksDigisosId: string) =>
    Promise.all(
        [
            getGetDraftsQueryKey(fiksDigisosId),
            getHentKlagerQueryKey(fiksDigisosId),
            getGetSaksDetaljerQueryKey(fiksDigisosId),
            getHentSaksStatuserQueryKey(fiksDigisosId),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    );
