import { getLegalDocument, renderLegalDocumentHtml } from "@/lib/legal/documents";

export const revalidate = 86400;

export async function GET(
  _request: Request,
  context: { params: Promise<{ doc: string }> }
) {
  const { doc } = await context.params;
  const legalDoc = getLegalDocument(doc);
  if (!legalDoc) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(renderLegalDocumentHtml(legalDoc), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${legalDoc.downloadName}"`,
      "Cache-Control": "public, max-age=86400",
    },
  });
}
