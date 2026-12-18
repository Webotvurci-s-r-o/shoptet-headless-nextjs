import type { ElementType, ReactNode } from "react";
import { toneClasses, type Tone } from "@/lib/domain/tone";

/** A flat panel in the colour of a thing (v5). Text colour comes with the tone (AA); no tone = neutral limewash. */
export function TonePanel({
  tone,
  as: Tag = "div",
  className = "",
  children,
}: {
  tone?: Tone | null;
  as?: ElementType;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag data-tone={tone ?? "neutral"} className={`${toneClasses(tone)} ${className}`.trim()}>
      {children}
    </Tag>
  );
}
