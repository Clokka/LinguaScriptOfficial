// The student's homework, shown where they land (/home and /discover). Renders
// nothing for anyone who isn't a student in a class with a video set.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GraduationCap, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface Task {
  assignment_id: string; film_id: string; school_name: string; title: string;
  thumbnail_url: string | null; note: string | null; due_at: string | null;
}

export function HomeworkCard() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);

  useEffect(() => {
    if (!user) { setTasks([]); return; }
    let alive = true;
    supabase.rpc("my_class_tasks").then(({ data }) => { if (alive) setTasks((data || []) as Task[]); });
    return () => { alive = false; };
  }, [user]);

  if (!tasks.length) return null;
  return (
    <section aria-label="Homework" className="space-y-3 rounded-2xl border border-primary/30 bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold"><GraduationCap className="h-5 w-5 text-primary" />Your homework</h2>
        <Link to="/classes" className="text-sm text-muted-foreground underline">See all ({tasks.length})</Link>
      </div>
      {tasks.slice(0, 3).map((t) => (
        <Link key={t.assignment_id} to={`/watch/${t.film_id}`} className="flex items-center gap-3 rounded-xl border border-border p-2 hover:border-primary/50">
          {t.thumbnail_url
            ? <img src={t.thumbnail_url} alt="" className="aspect-video w-24 shrink-0 rounded-md object-cover" />
            : <span className="flex aspect-video w-24 shrink-0 items-center justify-center rounded-md bg-secondary"><Play className="h-5 w-5" /></span>}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{t.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {t.school_name}{t.due_at && ` · Due ${new Date(t.due_at).toLocaleDateString()}`}
            </p>
            {t.note && <p className="truncate text-xs">{t.note}</p>}
          </div>
        </Link>
      ))}
    </section>
  );
}
