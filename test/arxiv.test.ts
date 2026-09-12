import { describe, expect, it, vi } from "vitest";
import {
  ARXIV_REQUEST_INTERVAL_MS,
  ArxivRequestScheduler,
  buildArxivUrl,
  getArxivRequestScheduler,
  mapArxivEntry,
  parseArxivFeed,
  searchArxiv,
} from "../src/lib/server/sources/arxiv";

const atomResponse = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"
      xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">
  <opensearch:totalResults>1</opensearch:totalResults>
  <entry>
    <id>http://arxiv.org/abs/2401.01234v2</id>
    <title>  A structured XML example  </title>
    <summary>A paper parsed from Atom XML.</summary>
    <published>2024-01-03T12:00:00Z</published>
    <author><name>Yuan Li</name></author>
    <author><name>Yue Huang</name></author>
    <link href="http://arxiv.org/abs/2401.01234v2" rel="alternate" type="text/html" />
    <link href="http://arxiv.org/pdf/2401.01234v2" rel="related" type="application/pdf" title="pdf" />
  </entry>
</feed>`;

describe("arXiv client", () => {
  it("builds a keyword, year and paginated Atom API URL", () => {
    const url = new URL(
      buildArxivUrl({
        keyword: "multimodal models",
        year: { from: 2021, to: 2025 },
        page: 2,
      }),
    );

    expect(url.searchParams.get("search_query")).toBe(
      "all:multimodal models AND submittedDate:[202101010000 TO 202512312359]",
    );
    expect(url.searchParams.get("start")).toBe("20");
    expect(url.searchParams.get("max_results")).toBe("20");
  });

  it("parses Atom XML through the XML parser", () => {
    const feed = parseArxivFeed(atomResponse);

    expect(feed.total).toBe(1);
    expect(feed.entries).toHaveLength(1);
  });

  it("maps an Atom entry to a unified paper record", () => {
    const { entries } = parseArxivFeed(atomResponse);
    const paper = mapArxivEntry(entries[0]!);

    expect(paper).toEqual({
      title: "A structured XML example",
      authors: ["Yuan Li", "Yue Huang"],
      abstract: "A paper parsed from Atom XML.",
      year: 2024,
      venue: "arXiv",
      identifier: "arXiv:2401.01234v2",
      citationCount: null,
      sources: ["arXiv"],
      openAccessStatus: "open",
      pdfUrl: "http://arxiv.org/pdf/2401.01234v2",
      officialUrl: "http://arxiv.org/abs/2401.01234v2",
    });
  });

  it("uses a mock XML response without making a network request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => atomResponse,
    });

    const result = await searchArxiv({ keyword: "paper", page: 1 }, fetchMock);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.total).toBe(1);
    expect(result.pageSize).toBe(20);
    expect(result.papers[0]?.identifier).toBe("arXiv:2401.01234v2");
  });

  it("queues concurrent tasks and enforces the three-second interval", async () => {
    let currentTime = 0;
    const starts: number[] = [];
    const sleepMock = vi.fn(async (milliseconds: number) => {
      currentTime += milliseconds;
    });
    const scheduler = new ArxivRequestScheduler({
      now: () => currentTime,
      sleep: sleepMock,
    });

    const first = scheduler.schedule(async () => {
      starts.push(currentTime);
      return "first";
    });
    const second = scheduler.schedule(async () => {
      starts.push(currentTime);
      return "second";
    });

    await expect(Promise.all([first, second])).resolves.toEqual([
      "first",
      "second",
    ]);
    expect(starts).toEqual([0, ARXIV_REQUEST_INTERVAL_MS]);
    expect(sleepMock).toHaveBeenCalledWith(ARXIV_REQUEST_INTERVAL_MS);
  });

  it("does not start the next task until the previous task finishes", async () => {
    let releaseFirst!: () => void;
    const firstFinished = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let firstFinishedFlag = false;
    let secondStarted = false;
    const scheduler = new ArxivRequestScheduler({
      now: () => 0,
      sleep: async () => undefined,
    });

    const first = scheduler.schedule(async () => {
      await firstFinished;
      firstFinishedFlag = true;
    });
    const second = scheduler.schedule(async () => {
      secondStarted = true;
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(secondStarted).toBe(false);
    releaseFirst();
    await Promise.all([first, second]);
    expect(firstFinishedFlag).toBe(true);
    expect(secondStarted).toBe(true);
  });

  it("routes concurrent client searches through the same scheduler", async () => {
    let currentTime = 0;
    let activeRequests = 0;
    let peakActiveRequests = 0;
    const requestStarts: number[] = [];
    const scheduler = new ArxivRequestScheduler({
      now: () => currentTime,
      sleep: async (milliseconds: number) => {
        currentTime += milliseconds;
      },
    });
    const fetchMock = vi.fn().mockImplementation(async () => {
      activeRequests += 1;
      peakActiveRequests = Math.max(peakActiveRequests, activeRequests);
      requestStarts.push(currentTime);
      activeRequests -= 1;
      return { ok: true, status: 200, text: async () => atomResponse };
    });

    const results = await Promise.all([
      searchArxiv({ keyword: "first", page: 1 }, fetchMock, scheduler),
      searchArxiv({ keyword: "second", page: 1 }, fetchMock, scheduler),
    ]);

    expect(results).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(peakActiveRequests).toBe(1);
    expect(requestStarts).toEqual([0, ARXIV_REQUEST_INTERVAL_MS]);
  });

  it("continues the queue after a failed request", async () => {
    const completed: string[] = [];
    const scheduler = new ArxivRequestScheduler({
      now: () => 0,
      sleep: async () => undefined,
    });

    const failed = scheduler.schedule(async () => {
      throw new Error("mock failure");
    });
    const next = scheduler.schedule(async () => {
      completed.push("next");
    });

    await expect(failed).rejects.toThrow("mock failure");
    await expect(next).resolves.toBeUndefined();
    expect(completed).toEqual(["next"]);
  });

  it("shares one scheduler singleton across client calls", () => {
    expect(getArxivRequestScheduler()).toBe(getArxivRequestScheduler());
  });

  it("rejects malformed XML instead of splitting strings", () => {
    expect(() => parseArxivFeed("<feed>")).toThrow("invalid XML");
  });
});
