import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Gift, Copy, Check, Loader2, Sparkles, Crown } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { GiftPicker, giftName, type Gift as PetGift } from "./GiftPicker";
import { ProLength } from "./ProLength";
import { proGiftName } from "@/lib/proLength";

const PUBLIC_ORIGIN = "https://linguascript.co.uk";

interface LinkRow {
  id: string;
  token: string;
  label: string | null;
  to_name?: string | null;
  pet_id: string;
  days?: number | null;
  accessories?: string[] | null;
  active: boolean;
  created_at: string;
}

interface ClaimRow {
  user_id: string;
  email: string | null;
  display_name: string | null;
  username: string | null;
  link_label: string | null;
  is_pro: boolean;
  claimed_at: string;
}

type RpcFn = (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

type AnyFrom = {
  from: (t: string) => {
    select: (s: string) => {
      order: (c: string, o: { ascending: boolean }) => {
        limit: (n: number) => Promise<{ data: LinkRow[] | null }>;
      };
    };
  };
};

/**
 * Reusable Pro + pet giveaway links (unlimited claims per link),
 * plus the roster of every account that redeemed one.
 */
export function ChameleonLinks() {
  const [label, setLabel] = useState("");
  const [toName, setToName] = useState("");
  const [gift, setGift] = useState<PetGift>({ petId: "chameleon", extras: [] });
  const [days, setDays] = useState<number | null>(30);
  const [minting, setMinting] = useState(false);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);

  const load = async () => {
    const [{ data: linkData }, { data: claimData }] = await Promise.all([
      (supabase as unknown as AnyFrom)
        .from("pro_chameleon_links")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(25),
      (supabase.rpc as unknown as RpcFn)("admin_list_pro_chameleon_claims"),
    ]);
    setLinks(linkData ?? []);
    setClaims((claimData as ClaimRow[] | null) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const mint = async () => {
    setMinting(true);
    const { data, error } = await (supabase.rpc as unknown as RpcFn)(toName.trim() ? "create_named_gift_link" : "create_pro_chameleon_link", {
      ...(toName.trim() ? { _to_name: toName.trim() } : { _label: label.trim() || null }),
      _pet_id: gift.petId,
      _accessories: gift.extras,
      _days: days,
    });
    setMinting(false);
    const payload = data as { token?: string; error?: string } | null;
    if (error || payload?.error) {
      toast({
        title: "Couldn't create giveaway link",
        description: payload?.error ?? error?.message ?? "Unknown error",
        variant: "destructive",
      });
      return;
    }
    toast({ title: "Giveaway link created" });
    setLabel("");
    setToName("");
    void load();
  };

  const toggle = async (row: LinkRow) => {
    // Pause sits next to Copy, so a slip of the thumb used to switch a brand new link off without a word.
    if (row.active && !window.confirm("Pause this link? People who open it will see that the giveaway has ended.")) return;
    const { error } = await (supabase as unknown as {
      from: (t: string) => {
        update: (v: Record<string, unknown>) => {
          eq: (c: string, v: string) => Promise<{ error: unknown }>;
        };
      };
    })
      .from("pro_chameleon_links")
      .update({ active: !row.active })
      .eq("id", row.id);
    toast(error
      ? { title: "That didn't save. Please try again.", variant: "destructive" }
      : { title: row.active ? "Link paused" : "Link is on again" });
    void load();
  };

  const copy = (token: string) => {
    navigator.clipboard.writeText(`${PUBLIC_ORIGIN}/pro-chameleon?token=${token}`);
    setCopied(token);
    window.setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="admin-card p-4 space-y-5">
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-lg bg-success/15 border border-success/30 flex items-center justify-center">
          <Gift className="w-4 h-4 text-success" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Pro + pet giveaway links
          </h2>
          <p className="text-xs text-muted-foreground">
            Write a name and it is a gift for one person: their name and yours are on it, and it
            works once. Leave the name empty and anyone with the link can claim it.
          </p>
        </div>
      </div>

      <GiftPicker gift={gift} onChange={setGift} />
      <ProLength days={days} onChange={setDays} />

      <div className="flex flex-col sm:flex-row gap-2">
        <Input
          placeholder="Who is it for? (e.g. Eleyna)"
          value={toName}
          maxLength={40}
          onChange={(e) => setToName(e.target.value)}
          className="bg-secondary/50 border-border"
        />
        <Input
          placeholder="Campaign label (e.g. TikTok launch)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="bg-secondary/50 border-border"
        />
        <Button variant="default" onClick={mint} disabled={minting || days === 0} className="gap-2">
          {minting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Create link
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {links.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">No giveaway links yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {links.map((l) => (
                <div key={l.id} className="admin-row p-3 flex items-center gap-3">
                  <img src={`/pets/thumbs/${l.pet_id}.webp`} alt="" width={40} height={40} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground truncate">
                      {l.to_name ? `For ${l.to_name}` : l.label ?? giftName(l.pet_id, l.accessories)}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {!l.active && <b className="text-destructive">Paused, nobody can open it · </b>}
                      {[proGiftName(l.days ?? null), (l.to_name || l.label) && giftName(l.pet_id, l.accessories)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" className="gap-1" disabled={!l.active} onClick={() => copy(l.token)}>
                    {copied === l.token ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => toggle(l)}>
                    {l.active ? "Pause" : "Resume"}
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-border/50 space-y-2">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-foreground" />
              <h3 className="text-sm font-semibold text-foreground">
                Claimed accounts ({claims.length})
              </h3>
            </div>
            {claims.length === 0 ? (
              <p className="text-sm text-muted-foreground italic">Nobody has claimed yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {claims.map((c) => (
                  <div
                    key={`${c.user_id}-${c.claimed_at}`}
                    className="flex items-center gap-3 text-sm admin-row px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate">
                        {c.display_name ?? c.username ?? "Learner"}
                        <span className="text-muted-foreground"> · {c.email ?? "no email"}</span>
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.link_label ?? "Giveaway"} ·{" "}
                        {new Date(c.claimed_at).toLocaleDateString()}
                      </p>
                    </div>
                    {c.is_pro && (
                      <span className="text-[10px] uppercase tracking-wide text-foreground bg-secondary rounded px-2 py-1">
                        Pro
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
