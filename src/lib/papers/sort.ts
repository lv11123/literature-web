import type { PaperRecord } from "../../types/paper";

export type ComprehensiveSortWeights = {
  relevance: number;
  recency: number;
  citations: number;
  openPdf: number;
};

export const DEFAULT_COMPREHENSIVE_SORT_WEIGHTS: Readonly<ComprehensiveSortWeights> =
  {
    relevance: 0.4,
    recency: 0.25,
    citations: 0.2,
    openPdf: 0.15,
  };

export type ComprehensiveSortOptions = {
  weights?: Partial<ComprehensiveSortWeights>;
  referenceYear?: number;
  recencyWindowYears?: number;
};

type PaperScores = {
  relevance: number;
  recency: number;
  citations: number;
  openPdf: number;
  total: number;
};

export function sortPapers<T extends PaperRecord>(
  papers: readonly T[],
  keyword: string,
  options: ComprehensiveSortOptions = {},
): T[] {
  const weights = resolveWeights(options.weights);
  const referenceYear = options.referenceYear ?? new Date().getFullYear();
  const recencyWindowYears = options.recencyWindowYears ?? 10;
  validateSortOptions(referenceYear, recencyWindowYears);

  const maxCitationCount = Math.max(
    ...papers.map((paper) => paper.citationCount ?? 0),
    0,
  );
  const scored = papers.map((paper, index) => ({
    paper,
    index,
    scores: calculatePaperScores(
      paper,
      keyword,
      maxCitationCount,
      referenceYear,
      recencyWindowYears,
      weights,
    ),
  }));

  return scored.sort(compareScoredPapers).map(({ paper }) => paper);
}

function resolveWeights(
  overrides: Partial<ComprehensiveSortWeights> = {},
): ComprehensiveSortWeights {
  const weights = { ...DEFAULT_COMPREHENSIVE_SORT_WEIGHTS, ...overrides };
  const values = Object.values(weights);
  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error(
      "Comprehensive sort weights must be finite and non-negative",
    );
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    throw new Error("Comprehensive sort weights must have a positive total");
  }

  return {
    relevance: weights.relevance / total,
    recency: weights.recency / total,
    citations: weights.citations / total,
    openPdf: weights.openPdf / total,
  };
}

function calculatePaperScores(
  paper: PaperRecord,
  keyword: string,
  maxCitationCount: number,
  referenceYear: number,
  recencyWindowYears: number,
  weights: ComprehensiveSortWeights,
): PaperScores {
  const relevance = calculateRelevanceScore(paper, keyword);
  const recency = calculateRecencyScore(
    paper.year,
    referenceYear,
    recencyWindowYears,
  );
  const citations = calculateCitationScore(
    paper.citationCount,
    maxCitationCount,
  );
  const openPdf =
    paper.openAccessStatus === "open" && hasText(paper.pdfUrl) ? 1 : 0;

  return {
    relevance,
    recency,
    citations,
    openPdf,
    total:
      relevance * weights.relevance +
      recency * weights.recency +
      citations * weights.citations +
      openPdf * weights.openPdf,
  };
}

function calculateRelevanceScore(paper: PaperRecord, keyword: string): number {
  const terms = tokenize(keyword);
  if (terms.length === 0) {
    return 0;
  }

  const title = normalizeText(paper.title);
  const authors = normalizeText(paper.authors.join(" "));
  const abstract = normalizeText(paper.abstract ?? "");
  const matchedWeight = terms.reduce((total, term) => {
    if (containsTerm(title, term)) {
      return total + 1;
    }
    if (containsTerm(authors, term)) {
      return total + 0.65;
    }
    if (containsTerm(abstract, term)) {
      return total + 0.55;
    }
    return total;
  }, 0);

  return matchedWeight / terms.length;
}

function calculateRecencyScore(
  year: number | null,
  referenceYear: number,
  recencyWindowYears: number,
): number {
  if (year === null) {
    return 0;
  }
  return clamp(
    1 - Math.max(0, referenceYear - year) / recencyWindowYears,
    0,
    1,
  );
}

function calculateCitationScore(
  citationCount: number | null,
  maxCitationCount: number,
): number {
  if (citationCount === null || citationCount <= 0 || maxCitationCount <= 0) {
    return 0;
  }
  return Math.log1p(citationCount) / Math.log1p(maxCitationCount);
}

function compareScoredPapers(
  left: { paper: PaperRecord; index: number; scores: PaperScores },
  right: { paper: PaperRecord; index: number; scores: PaperScores },
): number {
  return (
    compareNumbers(right.scores.total, left.scores.total) ||
    compareNumbers(right.scores.relevance, left.scores.relevance) ||
    compareNumbers(
      right.paper.year ?? -Infinity,
      left.paper.year ?? -Infinity,
    ) ||
    compareNumbers(
      right.paper.citationCount ?? -1,
      left.paper.citationCount ?? -1,
    ) ||
    left.index - right.index
  );
}

function compareNumbers(left: number, right: number): number {
  return left === right ? 0 : left > right ? 1 : -1;
}

function tokenize(value: string): string[] {
  return normalizeText(value).split(" ").filter(Boolean);
}

function containsTerm(value: string, term: string): boolean {
  if (value.split(" ").includes(term)) {
    return true;
  }
  return /[^\u0000-\u007f]/u.test(term) && value.includes(term);
}

function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function validateSortOptions(
  referenceYear: number,
  recencyWindowYears: number,
): void {
  if (!Number.isInteger(referenceYear) || referenceYear < 1) {
    throw new Error(
      "Comprehensive sort reference year must be a positive integer",
    );
  }
  if (!Number.isFinite(recencyWindowYears) || recencyWindowYears <= 0) {
    throw new Error("Comprehensive sort recency window must be positive");
  }
}

function hasText(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
