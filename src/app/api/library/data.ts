import type {
  LibraryItem,
  LibraryNote,
  LibraryResponse,
  LibraryTag,
} from "../../../types/library";
import type { PaperRecord, SearchResultPaper } from "../../../types/paper";

type LibraryItemRow = {
  id: string;
  paper_id: string;
  reading_status: LibraryItem["readingStatus"];
  created_at: string;
  updated_at: string;
};

type PaperRow = Omit<
  PaperRecord,
  | "authors"
  | "sources"
  | "citationCount"
  | "openAccessStatus"
  | "pdfUrl"
  | "officialUrl"
> & {
  id: string;
  authors: string[];
  citation_count: number | null;
  open_access_status: PaperRecord["openAccessStatus"];
  pdf_url: string | null;
  official_url: string | null;
};

type SourceRow = {
  paper_id: string;
  source: string;
};

type ItemTagRow = {
  library_item_id: string;
  tag_id: string;
};

type TagRow = {
  id: string;
  name: string;
  parent_id: string | null;
};

type NoteRow = {
  library_item_id: string;
  content: string;
  updated_at: string;
};

export function buildLibraryResponse(
  itemRows: LibraryItemRow[],
  paperRows: PaperRow[],
  sourceRows: SourceRow[],
  itemTagRows: ItemTagRow[],
  tagRows: TagRow[],
  noteRows: NoteRow[],
): LibraryResponse {
  const papers = new Map<string, SearchResultPaper>();
  for (const row of paperRows) {
    papers.set(row.id, {
      title: row.title,
      authors: row.authors,
      abstract: row.abstract,
      year: row.year,
      venue: row.venue,
      identifier: row.identifier,
      citationCount: row.citation_count,
      sources: [],
      openAccessStatus: row.open_access_status,
      pdfUrl: row.pdf_url,
      officialUrl: row.official_url,
    });
  }

  for (const row of sourceRows) {
    const paper = papers.get(row.paper_id);
    if (paper && !paper.sources.includes(row.source)) {
      paper.sources.push(row.source);
    }
  }

  const tagsByItem = groupValues(itemTagRows, "library_item_id", "tag_id");
  const notesByItem = new Map<string, LibraryNote>();
  for (const row of noteRows) {
    notesByItem.set(row.library_item_id, {
      content: row.content,
      updatedAt: row.updated_at,
    });
  }

  const items = itemRows.flatMap((row): LibraryItem[] => {
    const paper = papers.get(row.paper_id);
    if (!paper) {
      return [];
    }
    return [
      {
        id: row.id,
        readingStatus: row.reading_status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        paper,
        tags: tagsByItem.get(row.id) ?? [],
        note: notesByItem.get(row.id) ?? null,
      },
    ];
  });

  const tags: LibraryTag[] = tagRows.map((row) => ({
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
  }));

  return { items, tags };
}

function groupValues<T extends Record<string, string>>(
  rows: T[],
  key: keyof T,
  value: keyof T,
): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const group = grouped.get(row[key]);
    if (group) {
      group.push(row[value]);
    } else {
      grouped.set(row[key], [row[value]]);
    }
  }
  return grouped;
}
