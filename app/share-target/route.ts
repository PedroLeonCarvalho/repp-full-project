import { NextResponse } from "next/server";
import { getSession } from "@/features/auth/services/auth-service";
import {
  uploadSheetMusicFile,
  SheetMusicUploadError,
} from "@/features/music/services/sheet-music-upload-service";

/**
 * Web Share Target (see app/manifest.ts): receives a PDF shared from another app,
 * stores it with the regular upload rules, then opens the new-song form with it attached.
 * Always answers with a 303 so the browser follows up with a GET.
 */
export async function POST(request: Request) {
  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);

  const session = await getSession();
  if (!session?.customerId) {
    return redirectTo("/login");
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return redirectTo("/?shareError=" + encodeURIComponent("Nenhum PDF foi recebido."));
    }

    const uploaded = await uploadSheetMusicFile(file, session.customerId);
    const params = new URLSearchParams({ sharedPdf: uploaded.fileId, sharedName: uploaded.fileName });
    return redirectTo(`/?${params}`);
  } catch (err) {
    const message =
      err instanceof SheetMusicUploadError ? err.message : "Não foi possível receber o PDF compartilhado.";
    return redirectTo("/?shareError=" + encodeURIComponent(message));
  }
}
