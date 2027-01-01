import { Link, useLocation } from "react-router-dom";
/** My decks, Lists: the two parts of Words. */
export function WordTabs() {
  const lists = useLocation().pathname === "/lists";
  return <nav className="wt" aria-label="Words"><Link to="/flashcards" aria-current={lists ? undefined : "page"}>My decks</Link><Link to="/lists" aria-current={lists ? "page" : undefined}>Lists</Link></nav>;
}
