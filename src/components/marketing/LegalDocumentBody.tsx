import type { LegalDocument } from "@/lib/legal/documents";

export function LegalDocumentBody({ doc }: { doc: LegalDocument }) {
  return (
    <>
      {doc.blocks.map((block, index) => {
        if (block.type === "h2") {
          return (
            <h2 key={`${block.text}-${index}`} className="text-base font-bold text-foreground">
              {block.text}
            </h2>
          );
        }
        if (block.type === "p") {
          return <p key={`p-${index}`}>{block.text}</p>;
        }
        if (block.type === "ul") {
          return (
            <ul key={`ul-${index}`} className="list-disc space-y-1 pl-5">
              {block.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          );
        }
        return (
          <div key={`table-${index}`}>
            <ul className="space-y-3 md:hidden">
              {block.rows.map((row) => (
                <li
                  key={row.join("|")}
                  className="rounded-2xl border border-glass-border bg-surface/40 px-4 py-3"
                >
                  <dl className="space-y-2 text-sm">
                    {row.map((cell, cellIndex) => (
                      <div key={`${block.headers[cellIndex] ?? cellIndex}-${cell}`}>
                        <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                          {block.headers[cellIndex] ?? `Column ${cellIndex + 1}`}
                        </dt>
                        <dd className="mt-1 text-foreground">{cell}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <div className="table-h-scroll hidden max-w-full md:block">
              <table className="w-full min-w-[36rem] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-glass-border">
                    {block.headers.map((header) => (
                      <th key={header} className="py-2 pr-3 font-semibold text-foreground">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row) => (
                    <tr key={row.join("|")} className="border-b border-glass-border/70 align-top">
                      {row.map((cell) => (
                        <td key={cell} className="py-2 pr-3">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </>
  );
}
