import { highlight } from "@/lib/search/highlight";

/** One inline span (not a fragment), so a flex/grid gap on the parent never opens up between segments. Text with the words matching the query marked (not a colour-only cue: bold + underline lamp tone). */
export function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <span>
      {highlight(text, query).map((s, i) =>
        s.match ? (
          <mark key={i} className="rounded-[.15em] bg-lamp font-semibold text-on-lamp">
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </span>
  );
}
