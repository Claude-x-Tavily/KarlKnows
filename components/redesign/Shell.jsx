import Link from "next/link";
import s from "./Redesign.module.css";

// One job per page: these three are the whole menu.
const PAGES = [
  { href: "/", label: "Is it true?", icon: <><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5 21 21" /></> },
  { href: "/what-to-do", label: "What to do", icon: <path d="M4 6h3M4 12h3M4 18h3M11 6h9M11 12h9M11 18h9" /> },
  { href: "/my-people", label: "My people", icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.800 3.500 2.700 3.500 5.500" /></> },
];

function Nav({ on, className, onHome }) {
  return (
    <nav className={className} aria-label="Main">
      {PAGES.map((p) => (
        <Link key={p.href} href={p.href} aria-current={on === p.href ? "page" : undefined} onClick={p.href === "/" ? onHome : undefined}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">{p.icon}</svg>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

// tone: sky | fog | act | calm | night (see Redesign.module.css)
export default function Shell({ on, tone, onHome, children }) {
  return (
    <div className={s.shell} data-tone={tone}>
      <header className={s.header}>
        <Link href="/" className={s.brand} onClick={onHome}>
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="20" fill="#5d8395" />
            <path d="M13 6h4v30h-4zM23 6h4v30h-4zM13 10h14v4H13zM13 19h14v4H13z" fill="#c23b20" />
            <path d="M2 29c4-6 10-5 12-2 4-5 10-4 12 0 4-4 9-3 12 1A20 20 0 0 1 2 29z" fill="#f2f6f8" />
          </svg>
          Karl Knows
        </Link>
        <Nav on={on} onHome={onHome} className={s.topNav} />
      </header>
      {children}
      <Nav on={on} onHome={onHome} className={s.bottomNav} />
    </div>
  );
}
