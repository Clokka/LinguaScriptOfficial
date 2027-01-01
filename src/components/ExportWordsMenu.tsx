// "Export" on /vocabulary: the words shown (current language + deck filter) to
// Anki (CSV with Anki headers, re-import updates the same notes) or Quizlet
// (copied as word<TAB>meaning lines, Quizlet's default import format).
import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { getGuestWords } from "@/lib/guestWords";
import { saveFile } from "@/lib/saveFile";
import { track } from "@/lib/analytics";
import { baseMeaning, baseWord } from "@/lib/vocab";
import { toAnkiCsv, toQuizletText, type ExportWord } from "@linguascript/core/export";

type Filter = "all" | "red" | "orange" | "green";

async function loadWords(user: User | null, language: string, filter: Filter): Promise<ExportWord[]> {
  if (!user) {
    // Guest words are all new (red) until they sign up.
    return filter === "all" || filter === "red"
      ? getGuestWords().filter((g) => g.language === language).map((g) => ({ id: g.id, word: g.word, translation: g.translation, language: g.language, context: g.context, state: "red" }))
      : [];
  }
  const rows: ExportWord[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from("saved_words")
      .select("id, word, translation, language, context, lemma, lemma_translation, is_inflected, state, next_review, interval_days, state_changed_at, green_revealed_at")
      .eq("user_id", user.id).eq("language", language)
      .order("created_at", { ascending: false }).range(from, from + 999);
    if (filter !== "all") q = q.eq("state", filter);
    const { data, error } = await q;
    if (error) throw error;
    // The base form goes out ("habiter", not "habite"), the same as the cards show.
    rows.push(...((data as (ExportWord & { lemma: string | null; lemma_translation: string | null; is_inflected: boolean | null })[]) || []).map((w) => ({ ...w, word: baseWord(w), translation: baseMeaning(w) })));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

/** The installed app can't save files: say where it works instead of claiming it worked. */
const tooOld = () => toast.error("This version of the app can’t save files", {
  description: "Nothing was exported. Open linguascript.co.uk in Chrome, sign in, and tap Export there.",
  duration: 12000,
});

export function ExportWordsMenu({ user, language, filter, className = "gap-2 rounded-full", plain }: { user: User | null; language: string; filter: Filter; className?: string; plain?: boolean }) {
  const [busy, setBusy] = useState(false);
  const label = filter === "all" ? "all" : filter;

  const run = async (to: "anki" | "quizlet") => {
    setBusy(true);
    try {
      const words = await loadWords(user, language, filter);
      if (!words.length) { toast("No words to export yet. Save some words while you watch first."); return; }
      if (to === "anki") {
        if (await saveFile(`linguascript-${language}-${label}.csv`, toAnkiCsv(words), "text/csv") === "app-too-old") { tooOld(); return; }
        toast.success(`Exported ${words.length} words for Anki`, { description: "In Anki: File → Import → choose the file → Import." });
      } else {
        const text = toQuizletText(words);
        let copied = false;
        try { await navigator.clipboard.writeText(text); copied = true; } catch { /* clipboard blocked: download instead */ }
        if (!copied && await saveFile(`linguascript-${language}-${label}-quizlet.txt`, text, "text/plain") === "app-too-old") { tooOld(); return; }
        toast.success(copied ? `Copied ${words.length} words for Quizlet` : `Downloaded ${words.length} words for Quizlet`, {
          description: "In Quizlet: Create → Flashcard set → Import → paste. Keep Tab and New line selected.",
        });
      }
      track("words_exported", { to, count: words.length, filter, language });
    } catch (e) {
      console.error("[export]", e);
      toast.error("Couldn't export your words. Please try again.");
    } finally { setBusy(false); }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {plain ? <button type="button" className={className} disabled={busy}>{busy ? "Exporting…" : "Export"}</button> : <Button variant="outline" className={className} disabled={busy}>
          <Download className="w-4 h-4" /> {busy ? "Exporting…" : "Export"}
        </Button>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Exports {filter === "all" ? "all your words" : `your ${filter} words`} in this language
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void run("anki")}>
          <span className="flex flex-col"><span className="font-semibold">Anki</span><span className="text-xs text-muted-foreground">CSV file · word, meaning + sentence</span></span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("quizlet")}>
          <span className="flex flex-col"><span className="font-semibold">Quizlet</span><span className="text-xs text-muted-foreground">Copies your words to paste into Import</span></span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href="/words/anki-and-quizlet#export" className="text-xs text-muted-foreground">How to import →</a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
