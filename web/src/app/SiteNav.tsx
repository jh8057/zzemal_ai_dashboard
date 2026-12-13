import Link from "next/link";

import ThemeToggle from "./ThemeToggle";

const ITEMS = [
  { href: "/", label: "소개" },
  { href: "/dashboard", label: "대시보드" },
  { href: "/notes", label: "노트" },
  { href: "/about", label: "작동 방식" },
  { href: "/ask", label: "질문 창" },
];

export default function SiteNav({ current }: { current: string }) {
  return (
    <nav className="site-nav" aria-label="사이트 메뉴">
      <Link href="/" className="site-name">기록 대시보드</Link>
      <span className="site-links">
        {ITEMS.map((item) => (
          <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
        <ThemeToggle />
      </span>
    </nav>
  );
}
