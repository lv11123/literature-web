import type { OpenAccessStatus } from "../../types/paper";
import { getSafeExternalUrl } from "./safe-url";

export type OpenAccessEvidence = {
  source: string;
  officialOpenAccess?: boolean | null;
  licenseUrl?: string | null;
  pdfUrl?: string | null;
  officialUrl?: string | null;
};

export type OpenAccessDecision = {
  status: OpenAccessStatus;
  pdfUrl: string | null;
  officialUrl: string | null;
};

export function resolveOpenAccess(
  evidence: OpenAccessEvidence,
): OpenAccessDecision {
  const hasExplicitOpenAccess =
    evidence.officialOpenAccess === true ||
    (evidence.officialOpenAccess == null && hasText(evidence.licenseUrl));
  const hasExplicitClosedAccess = evidence.officialOpenAccess === false;
  const safePdfUrl =
    evidence.source === "arXiv"
      ? isArxivPdfUrl(evidence.pdfUrl)
        ? getSafeExternalUrl(evidence.pdfUrl)
        : null
      : getSafeExternalUrl(evidence.pdfUrl);
  const addressProvesOpenAccess =
    evidence.source === "arXiv" && safePdfUrl !== null;
  const hasDownloadablePdf =
    safePdfUrl !== null && (hasExplicitOpenAccess || addressProvesOpenAccess);

  return {
    status:
      hasExplicitOpenAccess || addressProvesOpenAccess
        ? "open"
        : hasExplicitClosedAccess
          ? "closed"
          : "unknown",
    pdfUrl: hasDownloadablePdf ? safePdfUrl : null,
    officialUrl: getSafeExternalUrl(evidence.officialUrl),
  };
}

export function getSafePdfUrl(value: string | null | undefined): string | null {
  return getSafeExternalUrl(value);
}

export function isArxivPdfUrl(value: string | null | undefined): boolean {
  if (!hasText(value)) {
    return false;
  }

  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      (hostname === "arxiv.org" || hostname === "export.arxiv.org") &&
      url.pathname.toLowerCase().startsWith("/pdf/")
    );
  } catch {
    return false;
  }
}

function hasText(value: string | null | undefined): value is string {
  return value !== null && value !== undefined && value.trim().length > 0;
}
