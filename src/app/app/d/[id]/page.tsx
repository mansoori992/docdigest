import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { canManage, getAccessibleDocument, listFolders } from "@/lib/teams";
import { DocView } from "@/components/doc-view";
import { MoveFolder } from "@/components/move-folder";

export default async function DocPage({ params }: PageProps<"/app/d/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const doc = await getAccessibleDocument(user, id).catch(() => null);
  if (!doc) notFound();
  const { t, locale } = await getDict();
  const folders = user.teamId && canManage(user, doc) ? await listFolders(user.teamId) : [];
  // Word files have no pages: cite numbered sections instead.
  const td = doc.sourceType === "docx" ? { ...t.doc, page: t.doc.section, coverage: t.doc.sectionCoverage } : t.doc;
  return (
    <>
      {folders.length > 0 && (
        <div className="mx-auto max-w-6xl px-5 pt-6 -mb-4 flex justify-end">
          <MoveFolder id={doc.id} folderId={doc.folderId} folders={folders} label={t.doc.folder} mine={t.app.myDocs} />
        </div>
      )}
      <DocView id={doc.id} t={td} locale={locale} />
    </>
  );
}
