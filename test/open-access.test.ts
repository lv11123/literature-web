import { describe, expect, it } from "vitest";
import {
  getSafePdfUrl,
  isArxivPdfUrl,
  resolveOpenAccess,
} from "../src/lib/papers/open-access";

describe("open access resolution", () => {
  it("accepts an official open-access field with a PDF URL", () => {
    expect(
      resolveOpenAccess({
        source: "OpenAlex",
        officialOpenAccess: true,
        pdfUrl: "https://repository.example/paper.pdf",
        officialUrl: "https://doi.org/10.1000/example",
      }),
    ).toEqual({
      status: "open",
      pdfUrl: "https://repository.example/paper.pdf",
      officialUrl: "https://doi.org/10.1000/example",
    });
  });

  it("does not expose a PDF when open access is explicitly false", () => {
    expect(
      resolveOpenAccess({
        source: "OpenAlex",
        officialOpenAccess: false,
        pdfUrl: "https://repository.example/paper.pdf",
        officialUrl: "https://doi.org/10.1000/example",
      }),
    ).toEqual({
      status: "closed",
      pdfUrl: null,
      officialUrl: "https://doi.org/10.1000/example",
    });
  });

  it("uses an explicit closed field over a conflicting license hint", () => {
    expect(
      resolveOpenAccess({
        source: "Crossref",
        officialOpenAccess: false,
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
        pdfUrl: "https://publisher.example/paper.pdf",
        officialUrl: "https://doi.org/10.1000/example",
      }),
    ).toEqual({
      status: "closed",
      pdfUrl: null,
      officialUrl: "https://doi.org/10.1000/example",
    });
  });

  it("keeps only the official URL when a generic PDF address is unconfirmed", () => {
    expect(
      resolveOpenAccess({
        source: "Crossref",
        pdfUrl: "https://publisher.example/paper.pdf",
        officialUrl: "https://doi.org/10.1000/example",
      }),
    ).toEqual({
      status: "unknown",
      pdfUrl: null,
      officialUrl: "https://doi.org/10.1000/example",
    });
  });

  it("accepts a Crossref PDF only when a license field is present", () => {
    expect(
      resolveOpenAccess({
        source: "Crossref",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
        pdfUrl: "https://publisher.example/paper.pdf",
        officialUrl: "https://doi.org/10.1000/example",
      }).pdfUrl,
    ).toBe("https://publisher.example/paper.pdf");
  });

  it("recognizes official arXiv PDF target addresses", () => {
    expect(isArxivPdfUrl("https://arxiv.org/pdf/2401.01234.pdf")).toBe(true);
    expect(
      resolveOpenAccess({
        source: "arXiv",
        pdfUrl: "https://arxiv.org/pdf/2401.01234.pdf",
        officialUrl: "https://arxiv.org/abs/2401.01234",
      }),
    ).toEqual({
      status: "open",
      pdfUrl: "https://arxiv.org/pdf/2401.01234.pdf",
      officialUrl: "https://arxiv.org/abs/2401.01234",
    });
  });

  it("does not treat a DOI landing page as a PDF", () => {
    expect(isArxivPdfUrl("https://doi.org/10.1000/example")).toBe(false);
  });

  it("rejects executable and private-network PDF targets", () => {
    expect(getSafePdfUrl("javascript:alert(1)")).toBeNull();
    expect(getSafePdfUrl("data:application/pdf;base64,AAAA")).toBeNull();
    expect(getSafePdfUrl("https://127.0.0.1/paper.pdf")).toBeNull();
    expect(
      getSafePdfUrl("https://169.254.169.254/latest/meta-data"),
    ).toBeNull();
    expect(getSafePdfUrl("https://[fc00::1]/paper.pdf")).toBeNull();
    expect(getSafePdfUrl("https://[::ffff:127.0.0.1]/paper.pdf")).toBeNull();
    expect(getSafePdfUrl("https://repository.example/paper.pdf")).toBe(
      "https://repository.example/paper.pdf",
    );
  });

  it("keeps an arXiv HTTP PDF compatible while rejecting unsafe schemes", () => {
    expect(isArxivPdfUrl("http://arxiv.org/pdf/2401.01234.pdf")).toBe(true);
    expect(
      resolveOpenAccess({
        source: "arXiv",
        pdfUrl: "javascript:alert(1)",
        officialUrl: "https://arxiv.org/abs/2401.01234",
      }),
    ).toEqual({
      status: "unknown",
      pdfUrl: null,
      officialUrl: "https://arxiv.org/abs/2401.01234",
    });
  });
});
