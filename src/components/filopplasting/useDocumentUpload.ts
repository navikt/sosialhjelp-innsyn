import { FileObject } from "@navikt/ds-react";
import { isFolder } from "./utils/validateFiles";
import * as R from "remeda";
import { UploadState } from "./api/useDocumentState";
import { Upload } from "tus-js-client";
import { browserEnv } from "@config/env";
import { getTusUploader, type UploadTarget } from "./utils/tusUploader";
import { useState } from "react";

export type UploadDestination = { contextId: string; target: UploadTarget };

export const useDocumentUpload = ({
    contextId,
    onUploadRemoved,
    onUploadsAdded,
    onSelect,
    target,
    prepareUpload,
}: {
    contextId: string;
    onUploadRemoved: (id: string) => void;
    onUploadsAdded: (uploads: UploadState[]) => void;
    onSelect?: (files: FileObject[]) => void;
    target?: UploadTarget;
    prepareUpload?: () => UploadDestination | Promise<UploadDestination>;
}) => {
    const [folderDropError, setFolderDropError] = useState(false);

    const startUpload = async (files: FileObject[]): Promise<number> => {
        const [folders, validFiles] = R.partition(files, (f) => isFolder(f));

        setFolderDropError(folders.length > 0);

        if (validFiles.length === 0) return 0;

        const destination = prepareUpload ? await prepareUpload() : { contextId, target };
        if (!destination.target) return 0;
        const { contextId: uploadContextId, target: uploadTarget } = destination;
        onSelect?.(validFiles);

        const optimisticUploads: UploadState[] = validFiles.map((file: FileObject) => {
            const correlationId = crypto.randomUUID();
            const upload = getTusUploader({
                contextId: uploadContextId,
                file,
                target: uploadTarget,
                correlationId,
            });
            upload.start();
            return {
                id: correlationId,
                correlationId,
                converted: false,
                originalFilename: file.file.name,
                size: file.file.size,
                status: "PENDING" as const,
            } satisfies UploadState;
        });
        onUploadsAdded(optimisticUploads);
        return validFiles.length;
    };

    // beforeRemove kjøres før raden fjernes, mens slett-knappen fortsatt finnes.
    const terminateUpload = async (tusUploadId: string, correlationId?: string, beforeRemove?: () => void) => {
        await Upload.terminate(`${browserEnv.NEXT_PUBLIC_UPLOAD_API_BASE}/tus/files/${tusUploadId}`);
        beforeRemove?.();
        onUploadRemoved(correlationId ?? tusUploadId);
    };

    return { startUpload, terminateUpload, folderDropError };
};
