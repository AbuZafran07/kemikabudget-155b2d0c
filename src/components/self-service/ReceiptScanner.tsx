import { useRef, useState } from "react";
import { Camera, Loader2, ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseReceipt, type ReceiptGuess } from "@/lib/receipt-parser";

// OCR berjalan di browser (Tesseract.js dari CDN) — tidak memakai AI berbayar / kredit Lovable.
const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

type TesseractGlobal = {
  recognize: (image: File, langs: string, opts?: { logger?: (m: { status: string; progress: number }) => void }) =>
    Promise<{ data: { text: string } }>;
};

let loader: Promise<TesseractGlobal> | null = null;
function loadTesseract(): Promise<TesseractGlobal> {
  const w = window as unknown as { Tesseract?: TesseractGlobal };
  if (w.Tesseract) return Promise.resolve(w.Tesseract);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_URL;
      s.async = true;
      s.onload = () => (w.Tesseract ? resolve(w.Tesseract) : reject(new Error("OCR tidak tersedia")));
      s.onerror = () => { loader = null; reject(new Error("Gagal memuat modul pembaca struk. Periksa koneksi internet.")); };
      document.head.appendChild(s);
    });
  }
  return loader;
}

const rp = (n: number) => "Rp " + new Intl.NumberFormat("id-ID").format(n);

interface Props {
  /** dipanggil saat user menekan "Pakai" */
  onApply: (guess: ReceiptGuess) => void;
  label?: string;
}

/**
 * Tombol "Scan struk": ambil foto struk (kamera HP / file), baca nominal & tanggal sebagai saran isian.
 * Hasil hanya saran — user tetap memeriksa dan mengubah. Foto tetap perlu diunggah sebagai lampiran bukti.
 */
export const ReceiptScanner = ({ onApply, label = "Scan struk" }: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [guess, setGuess] = useState<ReceiptGuess | null>(null);
  const [error, setError] = useState("");

  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(""); setGuess(null); setProgress(0);
    try {
      const T = await loadTesseract();
      const { data } = await T.recognize(file, "ind+eng", {
        logger: (m) => { if (m.status === "recognizing text") setProgress(Math.round(m.progress * 100)); },
      });
      const g = parseReceipt(data.text || "");
      if (!g.amount && !g.date) setError("Nominal dan tanggal tidak terbaca. Coba foto lebih dekat dan terang, atau isi manual.");
      setGuess(g);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membaca struk");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <Button type="button" variant="outline" size="sm" className="gap-2" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        {busy ? `Membaca struk… ${progress}%` : label}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {guess && (guess.amount || guess.date) && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
          <ScanText className="h-4 w-4 text-primary" />
          <span>Terbaca:</span>
          {guess.merchant && <span className="font-medium">{guess.merchant}</span>}
          {guess.amount && <span>· {rp(guess.amount)}</span>}
          {guess.date && <span>· {guess.date.split("-").reverse().join("/")}</span>}
          <Button type="button" size="sm" className="h-7 ml-auto" onClick={() => { onApply(guess); setGuess(null); }}>Pakai</Button>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">Hasil baca hanya saran — periksa kembali. Foto struk tetap diunggah sebagai lampiran bukti.</p>
    </div>
  );
};
