import type { Metadata } from "next";
import Link from "next/link";
import { LibraryWorkspace } from "../../components/library-workspace";

export const metadata: Metadata = {
  title: "我的文献库 | 文献台",
};

export default function LibraryPage() {
  return (
    <div className="lit-page">
      <div className="lit-shell">
        <header className="lit-topbar">
          <div className="lit-brand">
            <div className="lit-logo" aria-hidden="true">
              <span>文</span>
            </div>
            <strong>文献台</strong>
          </div>
          <nav className="lit-nav" aria-label="一级导航">
            <Link className="lit-nav-item" href="/">
              <span className="lit-nav-icon" aria-hidden="true">
                ⌕
              </span>
              <span>发现文献</span>
            </Link>
            <Link
              className="lit-nav-item lit-nav-item-active"
              href="/library"
              aria-current="page"
            >
              <span className="lit-nav-icon" aria-hidden="true">
                ▤
              </span>
              <span>我的文献库</span>
            </Link>
          </nav>
          <div className="lit-top-actions">
            <Link className="lit-login" href="/login">
              账号设置
            </Link>
          </div>
        </header>

        <main className="lit-library-main" aria-labelledby="library-title">
          <LibraryWorkspace email={null} />
        </main>
      </div>
    </div>
  );
}
