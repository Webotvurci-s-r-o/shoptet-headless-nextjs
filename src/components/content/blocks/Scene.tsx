import { Img as Image } from "@/components/ui/Img";
import { editorialImage } from "@/content/editorial";
import { pageLocale } from "@/i18n/server";

/** Full-width scene from the editorial photos, cropped wide, inside the text column. */
export async function Scene({ id, className = "" }: { id: string; className?: string }) {
  const img = editorialImage(id);
  if (!img) return null;
  const lang = (await pageLocale()) === "en" ? "en" : "cs";
  return (
    <figure className={`my-10 ${className}`}>
      <Image
        src={img.src}
        alt={img.alt[lang]}
        width={img.width}
        height={img.height}
        sizes="(min-width: 56rem) 38rem, 100vw"
        className="aspect-16/10 w-full rounded-window object-cover"
      />
    </figure>
  );
}
