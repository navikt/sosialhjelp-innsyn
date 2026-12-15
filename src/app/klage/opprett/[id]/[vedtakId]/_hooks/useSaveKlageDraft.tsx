import { useDebounce } from "react-use";
import { useUpsertDraft } from "@generated/klage-controller/klage-controller";
import type { KlageUtkastDto } from "@generated/model";
import { invaliderKlageoversikt } from "../../../../_queries/invaliderKlage";
import { QueryKey, useQueryClient } from "@tanstack/react-query";
import { MAX_LEN_BACKGROUND } from "../_consts/consts";

const AUTOSAVE_DELAY_MS = 2000;

const useSaveKlageDraft = (fiksDigisosId: string, vedtakId: string, draftKey: QueryKey, begrunnelse: string) => {
    const queryClient = useQueryClient();
    const scope = { id: JSON.stringify(draftKey) };
    const { isPending, error, mutateAsync } = useUpsertDraft<Error>({
        mutation: {
            scope,
            onSuccess: async (lagret) => {
                await queryClient.cancelQueries({ queryKey: draftKey });
                const fantes = !!queryClient.getQueryData(draftKey);
                queryClient.setQueryData(draftKey, lagret);
                if (!fantes) void invaliderKlageoversikt(queryClient, fiksDigisosId);
            },
        },
    });

    const sistLagretTekst = () => queryClient.getQueryData<KlageUtkastDto | null>(draftKey)?.begrunnelse ?? "";
    const erEndret = (tekst: string) => tekst !== sistLagretTekst();

    const lagre = async (tekst: string) => {
        if (tekst.length > MAX_LEN_BACKGROUND) throw new Error("Begrunnelse er for lang");
        return mutateAsync({ fiksDigisosId, vedtakId, data: { begrunnelse: tekst || null } });
    };

    // Lagrer automatisk etter 2 sekunders inaktivitet. Hoppes over uten endring (ingen lagring ved første visning)
    // eller når teksten er for lang. Feil vises via `error`.
    const [, cancelAutosave] = useDebounce(
        () => {
            if (!erEndret(begrunnelse) || begrunnelse.length > MAX_LEN_BACKGROUND) return;
            void lagre(begrunnelse).catch(() => {});
        },
        AUTOSAVE_DELAY_MS,
        [begrunnelse]
    );

    return { isPending, error, scope, lagre, erEndret, cancelAutosave };
};

export default useSaveKlageDraft;
