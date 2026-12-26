// The light menu on /discover and /my-videos: links along the top on laptops, tabs at the bottom on phones.
// Styled in src/pages/discover.css.
import { NavLink } from "react-router-dom";

const LINKS = [
  { to: "/discover", label: "Films" },
  { to: "/my-videos", label: "My videos" },
  { to: "/flashcards", label: "Words" },
  { to: "/friends", label: "Friends" },
  { to: "/profile", label: "Me" },
];
const items = () => LINKS.map((l) => <NavLink key={l.to} to={l.to} end>{l.label}</NavLink>);

export const FilmTopLinks = () => <nav className="toplinks" aria-label="Main">{items()}</nav>;
export const FilmTabs = () => <nav className="lowtabs" aria-label="Main">{items()}</nav>;
