import { Link, useLocation } from "react-router-dom";
/** Today, Mine, Lists: the three parts of Words. */
export function WordTabs() {
  const here = useLocation().pathname;
  return <nav className="wt" aria-label="Words">{[["/flashcards", "Today"], ["/vocabulary", "Mine"], ["/lists", "Lists"]].map(([to, t]) => <Link key={to} to={to} aria-current={here === to ? "page" : undefined}>{t}</Link>)}</nav>;
}
