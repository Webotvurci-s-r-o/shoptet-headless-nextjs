import "./prose.css";
import { nbspHtml } from "@/lib/typography";

interface Props {
  /** Sanitized HTML (src/lib/content/sanitize.ts); never pass raw API HTML. */
  html: string;
  className?: string;
}

/** Typography for HTML from the Shoptet admin. */
export function Prose({ html, className = "" }: Props) {
  return <div className={`prose-shop ${className}`} dangerouslySetInnerHTML={{ __html: nbspHtml(html) }} />;
}
