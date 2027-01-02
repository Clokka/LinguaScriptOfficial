// The one way to get the Chrome extension. Laptop: the store button. Phone: the extension can't be added there,
// so send the link to yourself. Store clicks are counted by FunnelTracker.
import { useState } from "react";
import { Chrome, Mail } from "lucide-react";
import { STORE_LINKS } from "@/components/landing/StoreBadges";
import { track } from "@/lib/analytics";

const onPhone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const button = "inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[#34C759] px-7 text-lg font-bold text-[#08080B] transition-opacity hover:opacity-90";

export const GetExtension = ({ className = "" }: { className?: string }) => {
  const [msg, setMsg] = useState("");
  const link = STORE_LINKS.chrome;
  if (!onPhone) return (
    <div className={className}>
      <a className={button} href={link} target="_blank" rel="noopener noreferrer"><Chrome className="h-5 w-5" aria-hidden />Add to Chrome</a>
    </div>
  );
  const mail = `mailto:?subject=${encodeURIComponent("LinguaScript for my laptop")}&body=${encodeURIComponent(`Add LinguaScript to Chrome:\n${link}\n\nThen open Netflix or YouTube and tap a word.`)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setMsg("Copied. Now send it to yourself."); track("laptop_link_sent", { how: "copy" }); }
    catch { setMsg(link); }
  };
  return (
    <div className={className}>
      <p className="mb-4 text-base">LinguaScript works with Netflix and YouTube on a laptop. Send yourself the link for later.</p>
      <a className={button} href={mail} onClick={() => track("laptop_link_sent", { how: "email" })}><Mail className="h-5 w-5" aria-hidden />Email me the link</a>
      <button type="button" onClick={copy} className="mx-auto mt-3 block min-h-[44px] px-3 text-sm underline">Copy the link</button>
      <p role="status" className="break-all text-sm">{msg}</p>
    </div>
  );
};
