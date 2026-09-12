import type { PaperRecord } from "../../types/paper";
import { getSafeHttpsUrl } from "./safe-url";

export function getSafeOfficialDetailUrl(
  paper: Pick<PaperRecord, "officialUrl" | "sources">,
): string | null {
  if (!paper.officialUrl || paper.sources.length === 0) {
    return null;
  }

  const safeUrl = getSafeHttpsUrl(paper.officialUrl);
  if (!safeUrl) {
    return null;
  }

  try {
    const url = new URL(safeUrl);
    const path = url.pathname.toLowerCase();
    if (path.endsWith(".pdf")) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}
