import { AuthenticatedFetchError } from "@api/ssr/authenticatedFetch";
import { hentKlageForVedtak } from "@generated/ssr";

export const hentSendtKlage = async (fiksDigisosId: string, vedtakId: string) => {
    try {
        return await hentKlageForVedtak(fiksDigisosId, vedtakId);
    } catch (error) {
        if (error instanceof AuthenticatedFetchError && error.status === 404) return null;
        throw error;
    }
};
