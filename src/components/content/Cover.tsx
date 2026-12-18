import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { Img as Image } from "@/components/ui/Img";
import type { World } from "@/config/catalog";
import type { Image as DomainImage } from "@/lib/domain/image";

interface Props {
  world: World;
  image: DomainImage | null;
  sizes: string;
  /** Tailwind aspect and radius classes. */
  className?: string;
  priority?: boolean;
  /** Text shown on the empty plinth when the article has no cover yet. */
  fallbackLabel?: string;
}

/**
 * Article cover: a flat photo (direction v4 §2.5), no glass or lamp. The cover is a scene photo that fills the frame.
 * Without an image a quiet paper tile with the fallback label stays (never a broken box).
 */
export async function Cover({ world, image, sizes, className = "aspect-3/2 rounded-photo", priority = false, fallbackLabel }: Props) {
  const cs = getDictFor(await pageLocale());
  return (
    <div data-world={world} data-photo="" className={`relative overflow-hidden bg-w-wash ${className}`}>
      {image ? (
        <Image
          src={image.src}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover transition-transform duration-(--duration-slow) ease-(--ease-out) group-hover/post:scale-[1.035]"
        />
      ) : (
        <span aria-hidden="true" className="font-display absolute inset-0 grid place-items-center px-4 text-center text-display-s text-w-deep/70">
          {fallbackLabel ?? cs.content.coverFallback}
        </span>
      )}
    </div>
  );
}
