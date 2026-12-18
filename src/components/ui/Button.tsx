import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export type ButtonVariant = "primary" | "lamp" | "ghost";
export type ButtonSize = "md" | "lg";

const BASE =
  "inline-flex min-h-tap items-center justify-center gap-2 rounded-control px-5 py-2.5 font-semibold no-underline " +
  "transition-[background-color,box-shadow,transform] duration-(--duration-fast) active:scale-[.97] disabled:opacity-50";
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  lamp: "bg-lamp text-on-lamp hover:bg-white",
  ghost: "bg-transparent text-inherit shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-[color-mix(in_oklab,currentColor_8%,transparent)]",
};
const SIZES: Record<ButtonSize, string> = { md: "", lg: "min-h-13 px-6 text-[1.0625rem]" };

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = ""): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}

interface Common {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
}

export function Button({ variant, size, className, ...rest }: Common & ComponentProps<"button">) {
  return <button type="button" className={buttonClass(variant, size, className)} {...rest} />;
}

/** Link styled as a button (internal routes go through next/link). */
export function ButtonLink({ variant, size, className, href, ...rest }: Common & ComponentProps<typeof Link>) {
  return <Link href={href} className={buttonClass(variant, size, className)} {...rest} />;
}
