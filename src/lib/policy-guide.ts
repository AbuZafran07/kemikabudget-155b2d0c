import type { CaPolicySettings } from "@/lib/ca-policy";

export type PolicyTopic = "cash_advance" | "settlement" | "request" | "medical";

export function policyPoints(topic: PolicyTopic, p: CaPolicySettings): string[] {
  switch (topic) {
    case "cash_advance":
      return [
        p.enforce_lead_time
          ? `Ajukan Cash Advance paling lambat ${p.min_lead_days} hari sebelum tanggal mulai kegiatan.`
          : "Isi tanggal mulai dan selesai kegiatan dengan benar.",
        `Laporan realisasi wajib diajukan paling lambat ${p.settlement_due_days} hari setelah kegiatan selesai.`,
        ...(p.block_on_overdue_settlement
          ? ["Selama masih ada laporan realisasi yang terlambat, Cash Advance baru tidak dapat diajukan."]
          : []),
        "Dana pos anggaran harus cukup saat pengajuan; bila tidak cukup, pengajuan ditolak sistem dan perlu Transfer Anggaran.",
        "Gunakan rekening perusahaan sesuai kebijakan; selisih dana dikembalikan atau dibayarkan saat realisasi.",
      ];
    case "settlement":
      return [
        `Batas laporan: ${p.settlement_due_days} hari setelah kegiatan selesai.`,
        ...(p.require_settlement_attachment ? ["Setiap realisasi wajib melampirkan bukti (struk/nota/invoice)."] : []),
        ...(p.require_entertainment_nominative
          ? ["Pengeluaran pos Entertainment wajib dilengkapi Daftar Nominatif yang ditandatangani."]
          : []),
        "Bila realisasi melebihi nilai CA, kelebihannya harus tersedia di dana pos.",
      ];
    case "request":
      return [
        "Pilih pos anggaran yang sesuai; sisa dana pos ditampilkan di form.",
        "Pengajuan yang melebihi dana tersedia (setelah dikurangi pengajuan lain yang sedang berjalan) ditolak sistem.",
        ...(p.require_entertainment_nominative
          ? ["Pos Entertainment wajib dilengkapi Daftar Nominatif yang ditandatangani sebelum diselesaikan."]
          : []),
        "Lampirkan dokumen pendukung (penawaran, invoice) agar persetujuan lebih cepat.",
      ];
    case "medical":
      return [
        "Klaim mengikuti sisa plafon medical tahun berjalan yang tampil di halaman ini.",
        "Lampirkan kuitansi dan dokumen pendukung (resep/diagnosa) yang jelas terbaca.",
        "Klaim ditinjau HRGA lalu Finance sebelum disetujui dan dibayar.",
      ];
  }
}

