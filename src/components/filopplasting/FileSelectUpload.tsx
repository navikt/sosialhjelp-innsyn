import { Alert, BodyLong, Button, FileObject, FileUpload, Label, VStack } from "@navikt/ds-react";
import { ReactNode, useId } from "react";
import { allowedFileTypes } from "@components/filopplasting/consts";
import { UploadIcon } from "@navikt/aksel-icons";
import useIsMobile from "@utils/useIsMobile";

interface FileSelectUploadProps {
    label: ReactNode;
    headerId: string;
    description?: ReactNode;
    tag?: ReactNode;
    buttonText: string;
    error?: ReactNode;
    onSelect: (files: FileObject[]) => void;
    disabled?: boolean;
    currentCount: number;
    accept?: string;
    variant?: "default" | "warning";
    // Leses før «Velg filer» i knappens navn.
    srMessage?: string | null;
}

export const FileSelectUpload = ({
    label,
    headerId,
    description,
    tag,
    buttonText,
    error,
    onSelect,
    disabled,
    currentCount,
    accept = allowedFileTypes,
    variant = "default",
    srMessage,
}: FileSelectUploadProps) => {
    const isMobile = useIsMobile();
    const buttonId = useId();
    const srMessageId = useId();
    // En knapp kan peke på sin egen id i aria-labelledby for å beholde sin egen tekst i navnet.
    const labelledBy = srMessage ? `${srMessageId} ${buttonId}` : undefined;
    const dataColor = variant === "warning" ? "warning" : undefined;

    const labelContent =
        typeof label === "string" ? (
            isMobile ? (
                <Label htmlFor={buttonId} lang="no" data-color={dataColor}>
                    {label}
                </Label>
            ) : (
                // FileUpload.Dropzone rendrer allerede en <label> rundt label-propen.
                <Label as="span" lang="no" data-color={dataColor}>
                    {label}
                </Label>
            )
        ) : (
            label
        );

    const descriptionContent =
        description == null ? null : typeof description === "string" ? (
            <BodyLong lang="no" data-color={dataColor}>
                {description}
            </BodyLong>
        ) : (
            description
        );

    // Mobile: tag on top, label below (flex-col); Desktop: label left, tag right (flex-row)
    const headerSection = (
        <div className="flex flex-col ax-md:flex-row ax-md:justify-between ax-md:items-center gap-2" id={headerId}>
            <div className="order-2 ax-md:order-1">{labelContent}</div>
            {tag && <div className="order-1 ax-md:order-2">{tag}</div>}
        </div>
    );

    return (
        <>
            <span id={srMessageId} hidden>
                {srMessage}
            </span>
            {!isMobile ? (
                <FileUpload.Dropzone
                    className="flex flex-col"
                    // @ts-expect-error: Typen på Dropzone er string, men den sendes ned i en komponent som aksepterer ReactNode.
                    label={headerSection}
                    description={
                        descriptionContent ? <VStack className="mb-2">{descriptionContent}</VStack> : undefined
                    }
                    onSelect={onSelect}
                    accept={accept}
                    maxSizeInBytes={10 * 1024 * 1024}
                    fileLimit={{ max: 30, current: currentCount }}
                    multiple
                    disabled={disabled}
                    error={error}
                    id={buttonId}
                    aria-labelledby={labelledBy}
                />
            ) : (
                <VStack gap="space-16">
                    <VStack gap="space-2">
                        {headerSection}
                        {descriptionContent}
                    </VStack>
                    <FileUpload.Trigger accept={accept} maxSizeInBytes={10 * 1024 * 1024} multiple onSelect={onSelect}>
                        <Button
                            className="self-start"
                            variant="secondary"
                            icon={<UploadIcon aria-hidden />}
                            disabled={disabled}
                            id={buttonId}
                            aria-describedby={headerId}
                            aria-label={buttonText}
                            aria-labelledby={labelledBy}
                        >
                            {buttonText}
                        </Button>
                    </FileUpload.Trigger>
                    {error && (
                        <Alert variant="error" size="small">
                            {error}
                        </Alert>
                    )}
                </VStack>
            )}
        </>
    );
};
