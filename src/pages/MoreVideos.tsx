// /my-videos/more only opens for the guided tour. The calendar is now the week with a friend on /friends,
// and the language settings are on /profile (Rowan, 1 Jan 2027), so old links go there.
import { Navigate, useLocation } from "react-router-dom";
import { useTour } from "@/contexts/TourContext";
import Browse from "./Browse";

export default function MoreVideos() {
  const tour = useTour();
  const { search, state } = useLocation();
  if (tour.active) return <Browse />;
  const tab = new URLSearchParams(search).get("tab") ?? (state as { tab?: string } | null)?.tab;
  return <Navigate to={tab === "settings" ? "/profile?open=languages" : tab === "calendar" ? "/friends" : "/my-videos"} replace />;
}
