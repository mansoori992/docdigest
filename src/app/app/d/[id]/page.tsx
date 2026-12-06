import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDict } from "@/lib/i18n/server";
import { getOwnedDocument } from "@/lib/documents";
import { DocView } from "@/components/doc-view";

export default async function DocPage({ params }: PageProps<"/app/d/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const doc = await getOwnedDocument(user.id, id).catch(() => null);
  if (!doc) notFound();
  const { t, locale } = await getDict();
  return <DocView id={doc.id} t={t.doc} locale={locale} />;
}
