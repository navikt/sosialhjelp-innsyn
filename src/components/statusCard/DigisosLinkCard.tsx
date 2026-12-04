"use client";

import { LinkCard, LinkCardTitle, LinkCardDescription, LinkCardAnchor, LinkCardIcon } from "@navikt/ds-react/LinkCard";
import React, { forwardRef, JSX, PropsWithChildren, ReactNode, Ref } from "react";
import { Box, VStack } from "@navikt/ds-react";

import HoyreIkon from "./HoyreIkon";
import { Link } from "@i18n/navigation";
import useIsMobile from "@utils/useIsMobile";
import cx from "classnames";

export interface Props {
    href?: string;
    onClick?: () => void;
    loading?: boolean;
    description?: ReactNode;
    icon?: JSX.Element;
    cardIcon?: "download" | "expand" | "external-link";
    analyticsEvent?: string;
    analyticsData?: Record<string, unknown>;
    footer?: ReactNode;
    openInNewTab?: boolean;
    dataColor?: "neutral" | "accent";
    ariaLabel?: string;
    className?: string;
}

interface IconProps {
    icon: JSX.Element;
}

const Icon = ({ icon }: IconProps) => (
    <VStack
        justify="center"
        align="center"
        asChild
        className="rounded-xl p-2 bg-ax-bg-accent-soft text-ax-bg-accent-strong"
    >
        <LinkCardIcon>
            <Box asChild className="w-8 h-8 ax-md:h-10 ax-md:w-10">
                {icon}
            </Box>
        </LinkCardIcon>
    </VStack>
);

const DigisosLinkCard = (
    {
        href,
        onClick,
        loading,
        children,
        description,
        icon,
        cardIcon,
        analyticsEvent,
        analyticsData,
        footer,
        openInNewTab,
        dataColor = "neutral",
        ariaLabel,
        className,
    }: PropsWithChildren<Props>,
    ref: Ref<HTMLAnchorElement>
) => {
    const isMobile = useIsMobile();
    const size = isMobile ? "small" : "medium";
    const dataAttrs: Record<string, string> = {};
    if (analyticsEvent) {
        dataAttrs["data-umami-event"] = analyticsEvent;
        if (analyticsData) {
            for (const [k, v] of Object.entries(analyticsData)) {
                dataAttrs[`data-umami-event-${k}`] = String(v);
            }
        }
    }

    return (
        <LinkCard arrow={!cardIcon} size={size} data-color={dataColor}>
            {icon && <Icon icon={icon} />}
            <LinkCardTitle className="flex items-center justify-between">
                <LinkCardAnchor asChild>
                    {href === undefined ? (
                        <button
                            type="button"
                            onClick={onClick}
                            disabled={loading}
                            className={cx("min-w-0 flex-1 break-normal whitespace-normal text-left", className)}
                            {...dataAttrs}
                            {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
                        >
                            {children}
                        </button>
                    ) : (
                        <Link
                            href={href}
                            ref={ref}
                            onClick={onClick}
                            className={cx("min-w-0 flex-1 break-normal whitespace-normal", className)}
                            {...dataAttrs}
                            {...(openInNewTab ? { rel: "noopener noreferrer", target: "_blank" } : {})}
                            {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
                        >
                            {children}
                        </Link>
                    )}
                </LinkCardAnchor>
                <HoyreIkon ikon={cardIcon} />
            </LinkCardTitle>
            {description && <LinkCardDescription>{description}</LinkCardDescription>}
            {footer}
        </LinkCard>
    );
};
export default forwardRef(DigisosLinkCard);
