import { Img as Image } from "@/components/ui/Img";
import type { Shot } from "@/lib/content/product-story";
import { drawingFrame, SHOT_H, SHOT_W } from "@/lib/domain/dimensions";
import { imageUrl } from "@/lib/domain/image";
import type { Silhouette } from "@/lib/domain/silhouette";

/** One dimension: a label per size (garments) or a single label (objects). */
export interface DimLabel {
  name: string;
  values: string[];
}

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

/**
 * Technical drawing over the front packshot: extension lines, slash ticks and the value, width under
 * the product and height to its right. Pure SVG + CSS (lines draw in on scroll where supported), no JS.
 * Garment labels carry one value per size; the size radios around it pick which one shows (CSS :has).
 */
export function DimensionDrawing({
  shot,
  box,
  across,
  up,
  alt,
  labelledBy,
  chest = false,
}: {
  shot: Shot;
  box: Silhouette;
  across: DimLabel | null;
  up: DimLabel | null;
  alt: string;
  /** Id of a live element holding the description of the drawn size; overrides `alt` for assistive tech. */
  labelledBy?: string;
  /** Garments: the across line sits at chest height over the torso (sleeves excluded), not under the product. */
  chest?: boolean;
}) {
  const f = drawingFrame(box);
  const [l, t, r, b] = box;
  const L = l * SHOT_W;
  const T = t * SHOT_H;
  const R = r * SHOT_W;
  const B = b * SHOT_H;
  const gapY = Math.max((B - T) * 0.08, 8);
  const gapX = Math.max((R - L) * 0.12, 10);
  const tick = f.w * 0.012;
  // Bottoms: the waist line runs along the waistband over the full width.
  const waist = chest && across != null && /\bpas\b|waist/i.test(across.name);
  // The chest label sits just above the short extension lines: the pill is wider than the torso line on small screens.
  const y = waist ? T + (B - T) * 0.1 : chest ? T + (B - T) * 0.3 : B + gapY;
  const x = R + gapX;
  // Torso width without the sleeves for garments.
  const aL = chest && !waist ? L + (R - L) * 0.22 : L;
  const aR = chest && !waist ? R - (R - L) * 0.22 : R;
  // Shot units → percentages of the panel.
  const px = (v: number) => pct((v - f.x) / f.w);
  const py = (v: number) => pct((v - f.y) / f.h);

  const slash = (cx: number, cy: number) => <line className="dim-line" x1={cx - tick} y1={cy + tick} x2={cx + tick} y2={cy - tick} />;
  const value = (d: DimLabel) =>
    d.values.map((v, i) => (
      <span key={i} className="dim-v" data-i={d.values.length > 1 ? i : undefined}>
        {v}
      </span>
    ));

  return (
    <figure className="dim-drawing relative aspect-[4/3] overflow-hidden rounded-panel bg-w-wall" role="img" aria-label={labelledBy ? undefined : alt} aria-labelledby={labelledBy}>
      <div
        className="absolute"
        style={{ left: pct(-f.x / f.w), top: pct(-f.y / f.h), width: pct(SHOT_W / f.w), height: pct(SHOT_H / f.h) }}
      >
        <Image
          src={imageUrl(shot.image.src, "big")}
          alt=""
          fill
          sizes="(min-width: 64rem) 55vw, 100vw"
          className="object-contain mix-blend-multiply"
        />
      </div>
      <svg
        className="absolute inset-0 size-full overflow-visible"
        viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`}
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth={1}
      >
        <g className={chest ? "dim-on-fabric" : undefined}>
          {across ? (
            <>
              {chest ? null : (
                <>
                  <line className="dim-ext" data-dim="across" x1={L} y1={B + gapY * 0.35} x2={L} y2={y + gapY * 0.45} />
                  <line className="dim-ext" data-dim="across" x1={R} y1={B + gapY * 0.35} x2={R} y2={y + gapY * 0.45} />
                </>
              )}
              {chest ? (
                <>
                  <line className="dim-ext" data-dim="across" x1={aL} y1={y - gapY * 0.35} x2={aL} y2={y + gapY * 0.9} />
                  <line className="dim-ext" data-dim="across" x1={aR} y1={y - gapY * 0.35} x2={aR} y2={y + gapY * 0.9} />
                </>
              ) : null}
              <line className="dim-line" data-dim="across" x1={aL} y1={y} x2={aR} y2={y} />
              {slash(aL, y)}
              {slash(aR, y)}
            </>
          ) : null}
          {up ? (
            <>
              <line className="dim-ext" data-dim="up" x1={R + gapX * 0.3} y1={T} x2={x + gapX * 0.45} y2={T} />
              <line className="dim-ext" data-dim="up" x1={R + gapX * 0.3} y1={B} x2={x + gapX * 0.45} y2={B} />
              <line className="dim-line" data-dim="up" x1={x} y1={T} x2={x} y2={B} />
              {slash(x, T)}
              {slash(x, B)}
            </>
          ) : null}
        </g>
      </svg>
      {across ? (
        <figcaption className={`dim-label dim-label-x${chest ? (waist ? " dim-label-on dim-label-below" : " dim-label-on") : ""}`} style={{ left: px((L + R) / 2), top: py(chest && !waist ? y - gapY * 0.35 : y) }}>
          <span className="dim-name">{across.name}</span> {value(across)}
        </figcaption>
      ) : null}
      {up ? (
        <span className="dim-label dim-label-y" style={{ left: px(x), top: py((T + B) / 2) }}>
          <span className="dim-name">{up.name}</span> {value(up)}
        </span>
      ) : null}
    </figure>
  );
}
