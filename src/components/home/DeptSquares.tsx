import Link from "next/link";
import { Img } from "@/components/ui/Img";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import type { Department } from "@/lib/domain/layout";
import { nbsp } from "@/lib/typography";
import "./home.css";

/** Department slug -> square photo (public/editorial/v5, 2048²). */
const HEADERS: Readonly<Record<string, string>> = {
  odevy: "header-odevy",
  doplnky: "header-doplnky",
  domov: "header-domov",
  "stul-a-kuchyne": "header-stul-a-kuchyne",
  "psaci-stul": "header-psaci-stul",
};

/**
 * The five departments as squares (v5 §6.3): 1:1 photo, name in Archivo wide bottom left over a 0 to 55 % black
 * gradient (AA for white text), 4 px seams, no icons. On a phone the first one spans two columns.
 */
export async function DeptSquares({ departments }: { departments: Department[] }) {
  const cs = getDictFor(await pageLocale());
  const shown = departments.filter((d) => HEADERS[d.slug]);
  if (shown.length === 0) return null;
  return (
    <nav id="oddeleni" data-hood-src="headless:Menu,headless:DepartmentStats" data-testid="dept-index" aria-label={cs.home.deptSquares} className="dept-squares scroll-mt-24">
      {shown.map((d) => (
        <Link key={d.slug} href={d.href} data-testid="dept-square" className="dept-square">
          <Img src={`/editorial/v5/${HEADERS[d.slug]}.webp`} alt="" width={2048} height={2048} sizes="(min-width: 56rem) 20vw, 50vw" loading="lazy" className="size-full object-cover" />
          <span className="dept-square__name">{nbsp(d.title)}</span>
        </Link>
      ))}
    </nav>
  );
}
