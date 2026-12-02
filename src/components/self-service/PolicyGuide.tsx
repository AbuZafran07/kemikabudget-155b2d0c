import { useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useCaPolicySettings } from "@/hooks/useCaPolicy";
import { DEFAULT_CA_POLICY } from "@/lib/ca-policy";
import { policyPoints, type PolicyTopic } from "@/lib/policy-guide";

const TITLES: Record<PolicyTopic, string> = {
  cash_advance: "Aturan Cash Advance",
  settlement: "Aturan Laporan Realisasi",
  request: "Aturan Pengajuan Dana",
  medical: "Aturan Klaim Medical",
};

/** Ringkasan aturan yang relevan, bisa dilipat. Angka diambil dari Pengaturan Kebijakan CA. */
export const PolicyGuide = ({ topic, defaultOpen = false }: { topic: PolicyTopic; defaultOpen?: boolean }) => {
  const { data } = useCaPolicySettings();
  const [open, setOpen] = useState(defaultOpen);
  const points = policyPoints(topic, data ?? DEFAULT_CA_POLICY);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border bg-muted/30">
      <CollapsibleTrigger className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-medium">
        <span className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-primary" /> {TITLES[topic]}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="list-disc space-y-1 px-8 pb-3 text-sm text-muted-foreground">
          {points.map((p) => <li key={p}>{p}</li>)}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};
