import { useEffect, useState } from "react";
import { Gift, Copy, Check, Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { GiftPicker, giftName, type Gift as PetGift } from "./GiftPicker";

// Public site origin: gift links are meant to be opened by anyone, so we
// always emit them against the production domain regardless of whether the
// admin is being viewed inside the Lovable dashboard preview iframe.
const PUBLIC_ORIGIN = "https://linguascript.co.uk";

interface LinkRow {
  id: string;
  token: string;
  pet_id: string;
  accessories: string[] | null;
  claimed_by: string | null;
  claimed_at: string | null;
  created_at: string;
  expires_at: string;
}

export function PetLinks() {
  const { toast } = useToast();
  const [gift, setGift] = useState<PetGift>({ petId: "hedgehog", extras: [] });
  const [minting, setMinting] = useState(false);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchLinks = async () => {
    // pet_gift_links is not in the generated typed schema — access via untyped client.
    const { data } = await (supabase as unknown as {
      from: (t: string) => {
        select: (s: string) => {
          order: (col: string, opts: { ascending: boolean }) => {
            limit: (n: number) => Promise<{ data: LinkRow[] | null }>;
          };
        };
      };
    })
      .from("pet_gift_links")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) setLinks(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchLinks();
  }, []);

  const mint = async () => {
    setMinting(true);
    const { data, error } = await (
      supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: unknown; error: { message: string } | null }>
    )("create_gift_link", {
      p_pet_id: gift.petId,
      p_accessories: gift.extras.length > 0 ? gift.extras : null,
    });

    setMinting(false);
    const payload = data as { token?: string; error?: string } | null;
    if (error || payload?.error) {
      toast({
        title: "Couldn't create link",
        description: payload?.error ?? error?.message ?? "Unknown error",
        variant: "destructive",
      });
      return;
    }
    toast({ title: "Gift link created" });
    fetchLinks();
  };

  const copyLink = (token: string) => {
    const url = `${PUBLIC_ORIGIN}/gift?token=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(token);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="">
      <h2 className="text-lg font-semibold text-foreground mb-2 flex items-center gap-2">
        <Gift className="w-5 h-5 text-primary" /> Gift Links
      </h2>
      <p className="text-sm text-muted-foreground mb-4">
        One link for one person: the first to open it keeps the animal, wearing
        what you picked.
      </p>

      <div className="admin-card p-4 space-y-4">
        <GiftPicker gift={gift} onChange={setGift} />

        <Button
          variant="default"
          onClick={mint}
          disabled={minting}
          className="gap-2"
        >
          {minting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          Create gift link
        </Button>
      </div>

      <div className="mt-6">
        <h3 className="text-sm text-muted-foreground mb-3">Recent links</h3>
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : links.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">
            You haven't minted any gift links yet.
          </p>
        ) : (
          <div className="space-y-2">
            {links.map((row) => {
              const url = `${PUBLIC_ORIGIN}/gift?token=${row.token}`;
              const claimed = !!row.claimed_by;
              return (
                <div
                  key={row.id}
                  className="admin-row p-3 flex items-center gap-3"
                >
                  <img src={`/pets/thumbs/${row.pet_id}.webp`} alt="" width={40} height={40} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground truncate">
                      {giftName(row.pet_id, row.accessories)}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {url}
                    </p>
                  </div>
                  {claimed ? (
                    <span className="text-[10px] uppercase tracking-wide text-success bg-success/10 rounded px-2 py-1">
                      Claimed
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1"
                      onClick={() => copyLink(row.token)}
                    >
                      {copiedId === row.token ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
