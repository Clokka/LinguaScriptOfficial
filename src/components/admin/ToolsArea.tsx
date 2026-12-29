// The admin's "Tools" area: one card per outside tool, with Open and, where the tool allows it, a "Show here" frame.
import { useState } from "react";
import { ADMIN_TOOLS, type AdminTool } from "@/lib/adminTools";
import { Card, Out, Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/button";

const STATUS: Record<AdminTool["status"], { label: string; on: boolean }> = {
  ready: { label: "Ready", on: true },
  "needs-setup": { label: "Needs a link or login", on: false },
  "not-connected": { label: "Not connected yet", on: false },
};

const ToolCard = ({ tool }: { tool: AdminTool }) => {
  const [shown, setShown] = useState(false);
  const status = STATUS[tool.status];
  return (
    <Card title={tool.name} right={<Pill on={status.on}>{status.label}</Pill>}>
      <p className="mb-2 text-sm text-muted-foreground">{tool.what}</p>
      {tool.note && <p className="mb-3 text-xs text-muted-foreground">{tool.note}</p>}
      <div className="flex flex-wrap gap-2">
        <Out href={tool.openUrl}>Open {tool.name}</Out>
        {tool.embedUrl && (
          <Button variant="outline" size="sm" onClick={() => setShown((s) => !s)} aria-expanded={shown}>
            {shown ? "Hide here" : "Show here"}
          </Button>
        )}
      </div>
      {tool.embedUrl && shown && (
        <iframe
          title={`${tool.name} inside LinguaScript admin`}
          src={tool.embedUrl}
          className="mt-3 h-[420px] w-full rounded-lg border border-border bg-background"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      )}
      {tool.embedUrl && shown && (
        <p className="mt-2 text-xs text-muted-foreground">
          If this stays blank, the tool doesn't allow embedding. Use Open instead.
        </p>
      )}
    </Card>
  );
};

export default function ToolsArea() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {ADMIN_TOOLS.map((t) => <ToolCard key={t.id} tool={t} />)}
    </div>
  );
}
