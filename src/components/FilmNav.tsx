// The light menu on /discover and /my-videos: links along the top on laptops, tabs at the bottom on phones.
// Styled in src/pages/discover.css.
import { NavLink, useLocation } from "react-router-dom";

const LINKS = [
  { to: "/discover", label: "Films" },
  { to: "/my-videos", label: "My videos" },
  { to: "/flashcards", label: "Words" },
  { to: "/friends", label: "Friends" },
  { to: "/profile", label: "Me" },
];
// Mine and Lists belong to Words.
const Items = () => {
  const here = useLocation().pathname;
  return <>{LINKS.map((l) => <NavLink key={l.to} to={l.to} end className={({ isActive }) => (isActive || (l.to === "/flashcards" && (here === "/vocabulary" || here === "/lists")) ? "active" : undefined)}>{l.label}</NavLink>)}</>;
};

export const FilmTopLinks = () => <nav className="toplinks" aria-label="Main"><Items /></nav>;
export const FilmTabs = () => <nav className="lowtabs" aria-label="Main"><Items /></nav>;
