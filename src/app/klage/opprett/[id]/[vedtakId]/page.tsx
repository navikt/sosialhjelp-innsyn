import { redirect } from "next/navigation";
import { isKlageTilgjengelig } from "../../../_utils/isKlageTilgjengelig";
import { getDrafts, hentKlageForVedtak } from "@generated/ssr";

const Page = async ({ params }: { params: Promise<{ id: string; vedtakId: string }> }) => {
    const { id: fiksDigisosId, vedtakId } = await params;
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

    let utkastKlageId: string | undefined;
    try {
        const utkast = await getDrafts(fiksDigisosId);
        utkastKlageId = utkast.find((it) => it.vedtakId === vedtakId)?.klageId;
    } catch (_: unknown) {
        // NOOP: Ignorer feilen
    }
    if (utkastKlageId) {
        redirect(`/klage/opprett/${fiksDigisosId}/${vedtakId}/${utkastKlageId}`);
    }

    redirect(`/soknad/${fiksDigisosId}`);
};

export default Page;
