import type { ActionFieldErrors } from "@/lib/errors";

export interface UploadPreparation {
  documentId: string;
  storagePath: string;
  token: string;
  signedUrl: string;
  title: string;
  description: string | null;
  originalFilename: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
}

export interface ActionErrorState {
  ok: false;
  message?: string;
  formError?: string;
  fieldErrors?: ActionFieldErrors;
}

export type PrepareUploadResult = { ok: true; upload: UploadPreparation } | ActionErrorState;

export type ConfirmUploadResult =
  { ok: true; documentId: string; message: string } | ActionErrorState;

export type DocumentDownloadResult = { ok: true; url: string } | ActionErrorState;

export type PrepareReplaceResult = PrepareUploadResult;

export type ConfirmReplaceResult =
  { ok: true; documentId: string; message: string } | ActionErrorState;

export type DeleteDocumentResult = { ok: true; message: string } | ActionErrorState;

export type RetryIndexingResult = { ok: true; message: string } | ActionErrorState;
