import type { ReactNode } from "react";
import type { World } from "@/config/catalog";
import { Container } from "./Container";

interface Props {
  children: ReactNode;
  /** Department colours for everything inside. */
  world?: World;
  tone?: "paper" | "wash";
  className?: string;
  id?: string;
  "aria-labelledby"?: string;
}

const TONE = { paper: "", wash: "bg-w-wash" } as const;

/** Vertical rhythm (3–5 rem) + container. */
export function Section({ children, world, tone = "paper", className = "", ...rest }: Props) {
  return (
    <section data-world={world} className={`py-section ${TONE[tone]} ${className}`} {...rest}>
      <Container>{children}</Container>
    </section>
  );
}
