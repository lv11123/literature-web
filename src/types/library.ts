import type { SearchResultPaper } from "./paper";

export type LibraryReadingStatus = "unread" | "reading" | "read";

export type LibraryStatusFilter = LibraryReadingStatus | "all";

export type LibraryTag = {
  id: string;
  name: string;
  parentId: string | null;
};

export type LibraryNote = {
  content: string;
  updatedAt: string;
};

export type LibraryItem = {
  id: string;
  readingStatus: LibraryReadingStatus;
  createdAt: string;
  updatedAt: string;
  paper: SearchResultPaper;
  tags: string[];
  note: LibraryNote | null;
};

export type LibraryResponse = {
  items: LibraryItem[];
  tags: LibraryTag[];
};
