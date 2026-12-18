"use client";

import { getImageProps, type ImageProps } from "next/image";
import { preload } from "react-dom";
import { edgeImageLoader } from "@/lib/image/edge";

const avifLoader = (p: { src: string; width: number; quality?: number }) => edgeImageLoader(p, "avif");

/**
 * next/image replacement with edge-cacheable URLs (`/img/<w>/<q>/<source>/<path>.avif|.webp`, PERF-6). Cloudflare
 * caches by file extension and ignores `Vary: Accept`, so the format is chosen by the browser in a `<picture>`:
 * AVIF source, WebP `<img>` fallback (WebP alone was 1.5–2× the bytes). Same `srcset`, `sizes`, lazy loading and
 * layout as next/image (`getImageProps`); `display: contents` keeps `<picture>` out of the layout.
 * `priority`/`preload` preloads the AVIF set with `type`, so browsers without AVIF skip it.
 * A client component like next/image: a preload called from a server component becomes a hint in the RSC payload,
 * and prefetched routes would then download their LCP images (measured: +5 cards and the home macro on a category).
 * The loader stays inside this module, so server components pass only plain props.
 */
export function Img({ alt, ...props }: Omit<ImageProps, "loader">) {
  const { props: img } = getImageProps({ ...props, alt, loader: edgeImageLoader });
  const { props: avif } = getImageProps({ ...props, alt, loader: avifLoader });
  const sameAsImg = avif.src === img.src;
  if (props.priority || props.preload) {
    const set = sameAsImg ? img : avif;
    preload(set.src, {
      as: "image",
      ...(sameAsImg ? {} : { type: "image/avif" }),
      imageSrcSet: set.srcSet,
      imageSizes: set.sizes,
      fetchPriority: props.fetchPriority,
    });
  }
  return (
    <picture style={{ display: "contents" }}>
      {sameAsImg ? null : <source type="image/avif" srcSet={avif.srcSet} sizes={avif.sizes} />}
      <img {...img} alt={alt} />
    </picture>
  );
}
