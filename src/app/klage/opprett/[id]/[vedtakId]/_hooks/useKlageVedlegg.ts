import { useDocumentState } from "@components/filopplasting/api/useDocumentState";

export const useKlageVedlegg = (klageId: string | undefined) => {
    const { state, addUploads, removeUpload, allFilesUploaded, allValidated, hasFormErrors } =
        useDocumentState(klageId);
    const uploads = state.uploads ?? [];
    const vedleggHarFeil = !allValidated || hasFormErrors || uploads.some((upload) => upload.status === "FAILED");
    const alleVedleggLastetOpp = allFilesUploaded && uploads.every((upload) => upload.status === "COMPLETE");

    return {
        state,
        addUploads,
        removeUpload,
        vedleggHarFeil,
        alleVedleggLastetOpp,
        vedleggKlare: alleVedleggLastetOpp && !vedleggHarFeil,
        vedleggLaster: uploads.some((upload) => ["PENDING", "PROCESSING"].includes(upload.status)),
        validUploads: uploads.filter((upload) => upload.status === "COMPLETE" && !upload.validations?.length),
        completeUploads: uploads.filter((upload) => upload.status === "COMPLETE"),
    };
};
