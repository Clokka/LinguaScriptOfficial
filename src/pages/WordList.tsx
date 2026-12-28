// /list/<name>: a small word list from an Instagram Story (/ig/list/<name>), and one button that adds it.
// Signed in → saved_words (red), words they already have are left alone.
// Signed out → kept on this phone (guestWords), and moved to their account when they sign up.
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import { getGuestWords, saveGuestWord } from "@/lib/guestWords";
import { LANGS } from "@/lib/filmPicks";
import { FREQ_LISTS, WORD_LISTS } from "@/lib/wordLists";
import CommonWordsList from "./CommonWordsList";
import { normalizeToken } from "@/lib/vocab";
import { Seo } from "@/components/Seo";
import "./discover.css";
import "./goal.css";
import "./wordlist.css";

export default function WordListPage() {
  const { slug = "" } = useParams();
  const list = Object.prototype.hasOwnProperty.call(WORD_LISTS, slug) ? WORD_LISTS[slug] : null;
  const { user, loading } = useAuth();
  const [have, setHave] = useState<Set<string>>(new Set());
  const [state, setState] = useState<"idle" | "adding" | "added" | "error">("idle");

  // Which of these words do they already have?
  useEffect(() => {
    if (!list || loading) return;
    let off = false;
    if (!user) {
      setHave(new Set(getGuestWords().filter((w) => w.language === list.language).map((w) => normalizeToken(w.word))));
      return;
    }
    supabase.from("saved_words").select("word").eq("user_id", user.id).eq("language", list.language)
      .in("word", list.words.map(([w]) => w))
      .then(({ data }) => { if (!off) setHave(new Set((data ?? []).map((r) => normalizeToken(r.word)))); });
    return () => { off = true; };
  }, [list, user, loading]);

  if (Object.prototype.hasOwnProperty.call(FREQ_LISTS, slug)) return <CommonWordsList key={slug} slug={slug} />;
  if (!list) return <Navigate to="/words" replace />;

  const missing = list.words.filter(([w]) => !have.has(normalizeToken(w)));
  const done = missing.length === 0;

  const add = async () => {
    setState("adding");
    if (user) {
      const { error } = await supabase.from("saved_words").upsert(
        missing.map(([word, translation, say]) => ({
          user_id: user.id, word, translation, pronunciation: say ?? "", ipa: "", context: "",
          language: list.language, state: "red", is_phrase: /\s/.test(word),
        })) as never,
        { onConflict: "user_id,word,language", ignoreDuplicates: true },
      );
      if (error) { setState("error"); return; }
    } else {
      // Last first, so the first word on the list ends up on top.
      [...missing].reverse().forEach(([word, translation, say]) =>
        saveGuestWord({ word, translation, pronunciation: say ?? "", ipa: "", context: "", language: list.language }));
      // Private browsing can refuse to keep anything: say so instead of pretending.
      const kept = new Set(getGuestWords().map((w) => normalizeToken(w.word)));
      if (!missing.every(([w]) => kept.has(normalizeToken(w)))) { setState("error"); return; }
    }
    track("word_list_added", { list: slug, language: list.language, words: missing.length, signed_in: !!user });
    setHave(new Set(list.words.map(([w]) => normalizeToken(w))));
    setState("added");
    window.scrollTo(0, 0);
  };

  const n = missing.length, all = n === list.words.length;
  return (
    <div className="fh gl wl">
      <Seo title={list.title} description={`${list.words.map(([w]) => w).join(", ")}. Add them to your words, free.`} path={`/list/${slug}`} />
      <header><Link to="/">LinguaScript</Link></header>
      <main>
        <p className="stp" translate="no">{LANGS[list.language as keyof typeof LANGS]}</p>
        <h1>{list.title}</h1>
        <p className="sb">{list.sub}</p>
        {/* The answer sits above the list, so the cookie box at the bottom never covers it. */}
        <div aria-live="polite">
          {done && (
          <section className="end2">
            <h2>{state === "added" ? "Added" : "You have these"}</h2>
            {user || loading ? (
              <><p>They’re in your flashcards.</p><Link className="go" to={`/flashcards?lang=${list.language}`}>Practise them</Link></>
            ) : (
              <>
                <p>They’re saved on this phone. Make a free account to keep them.</p>
                <Link className="go" to="/auth?mode=signup&next=/flashcards" onClick={() => track("cta_clicked", { place: "word_list" })}>Keep my words</Link>
                <Link className="back" to="/flashcards">Practise first</Link>
              </>
            )}
          </section>
          )}
          {state === "error" && <p className="sum">That didn’t save. Check your internet and try again.</p>}
        </div>
        <ul className="cd ws">
          {list.words.map(([w, m, say]) => (
            <li key={w}>
              <b lang={list.language} translate="no">{w.replace(/'/g, "’")}{have.has(normalizeToken(w)) && <svg viewBox="0 0 24 24" role="img" aria-label="added"><path d="M5 13l5 5L19 7" /></svg>}</b>
              <span>{m}{say && <i translate="no">{say}</i>}</span>
            </li>
          ))}
        </ul>
        {!done && (
          <>
            <button className="go" onClick={add} disabled={state === "adding" || loading}>
              {state === "adding" ? "Adding…" : all ? `Add these ${n} words` : `Add the other ${n}`}
            </button>
            <p className="sum">Free. They go into your flashcards.</p>
          </>
        )}
      </main>
      <img className="cham" src="/brand/chameleon-side.webp" alt="" width={520} height={336} />
    </div>
  );
}
