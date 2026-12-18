import Link from "next/link";
import type { ComponentProps } from "react";
import { Icon, type IconName } from "./Icon";

export const ICON_BUTTON =
  "relative inline-grid size-11 place-items-center rounded-control border-0 bg-transparent text-inherit " +
  "transition-colors duration-(--duration-fast) hover:bg-[color-mix(in_oklab,currentColor_8%,transparent)]";

interface Props {
  icon: IconName;
  /** Accessible name; icon buttons have no visible text. */
  label: string;
  className?: string;
}

export function IconButton({ icon, label, className = "", children, ...rest }: Props & Omit<ComponentProps<"button">, "aria-label">) {
  return (
    <button type="button" aria-label={label} className={`${ICON_BUTTON} ${className}`} {...rest}>
      <Icon name={icon} />
      {children}
    </button>
  );
}

export function IconLink({ icon, label, className = "", iconClassName, stroke, children, ...rest }: Props & { iconClassName?: string; stroke?: number } & Omit<ComponentProps<typeof Link>, "aria-label">) {
  return (
    <Link aria-label={label} className={`${ICON_BUTTON} ${className}`} {...rest}>
      <Icon name={icon} className={iconClassName} stroke={stroke} />
      {children}
    </Link>
  );
}
