import { Img as Image } from "@/components/ui/Img";
import { HoverMacro } from "@/components/ui/HoverMacro";
import type { CSSProperties, ReactNode } from "react";
import { imageUrl, type Image as DomainImage } from "@/lib/domain/image";

interface Props {
  image: DomainImage | null;
  /** Material close-up faded in on hover and keyboard focus of the card (never on touch); loads on the first hover. */
  macro?: DomainImage | null;
  /** `cover` crops the 4:3 packshot to the frame; `contain` keeps tall or wide products whole. */
  fit?: "cover" | "contain";
  /** `big` in grids and cards, `orig` for hero and detail. */
  size?: "big" | "orig";
  /** next/image sizes hint. */
  sizes: string;
  /** Frame ratio, default 4:5. */
  ratio?: string;
  priority?: boolean;
  /** Raise the request priority (the LCP image). */
  fetchPriority?: "high";
  /** Load without waiting for the viewport (tiles above the fold that are not the preloaded LCP image). */
  eager?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * A product photo on a flat surface: no plinth, light or glass (direction v4 §2.5). The white of the packshot
 * multiplies into the `photo` colour, so the product sits on the page like a print. Server component.
 */
export function ProductImage({
  image,
  macro = null,
  fit = "cover",
  size = "big",
  sizes,
  ratio = "4 / 5",
  priority = false,
  fetchPriority,
  eager = false,
  className = "",
  children,
}: Props) {
  return (
    <div data-photo="" className={`relative overflow-hidden rounded-photo bg-photo ${className}`} style={{ aspectRatio: ratio } as CSSProperties}>
      {image ? (
        <Image
          data-product-img=""
          className={`absolute inset-0 size-full mix-blend-multiply ${fit === "contain" ? "object-contain" : "object-cover"}`}
          src={imageUrl(image.src, size)}
          alt={image.alt}
          width={image.width ?? 1200}
          height={image.height ?? 900}
          sizes={sizes}
          priority={priority}
          fetchPriority={fetchPriority}
          loading={eager && !priority ? "eager" : undefined}
        />
      ) : null}
      {macro ? (
        <HoverMacro
          className="product-macro absolute inset-0 size-full object-cover"
          src={imageUrl(macro.src, size)}
          alt=""
          aria-hidden="true"
          width={macro.width ?? 1200}
          height={macro.height ?? 900}
          sizes={sizes}
        />
      ) : null}
      {children}
    </div>
  );
}
