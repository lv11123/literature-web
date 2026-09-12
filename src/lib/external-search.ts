export const EXTERNAL_SEARCH_SOURCES = [
  { id: "cnki", label: "知网" },
  { id: "wanfang", label: "万方" },
  { id: "springer", label: "Springer" },
  { id: "ieee-xplore", label: "IEEE Xplore" },
] as const;

export type ExternalSearchSource =
  (typeof EXTERNAL_SEARCH_SOURCES)[number]["id"];

export function buildExternalSearchUrl(
  source: ExternalSearchSource,
  keyword: string,
): string {
  const encodedKeyword = encodeURIComponent(keyword);

  switch (source) {
    case "cnki":
      return `https://kns.cnki.net/kns8s/defaultresult/index?kw=${encodedKeyword}`;
    case "wanfang":
      return `https://s.wanfangdata.com.cn/paper?q=${encodedKeyword}`;
    case "springer":
      return `https://link.springer.com/search?query=${encodedKeyword}`;
    case "ieee-xplore":
      return `https://ieeexplore.ieee.org/search/searchresult.jsp?newsearch=true&queryText=${encodedKeyword}`;
  }
}
