import type { ComponentProps, ElementType } from "react";

type Props<T extends ElementType> = { as?: T } & ComponentProps<T>;

/** Shop width (90 rem) with fluid gutters. */
export function Container<T extends ElementType = "div">({ as, className = "", ...rest }: Props<T>) {
  const Tag: ElementType = as ?? "div";
  return <Tag className={`container-shop ${className}`} {...rest} />;
}
