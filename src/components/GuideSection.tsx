import React from 'react';
import { BookOpen, CheckCircle2, FileText, Code, Database, Sparkles, ExternalLink } from 'lucide-react';

export const GuideSection: React.FC = () => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
        <div className="flex items-center space-x-2 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-2">
          <Sparkles className="w-4 h-4" />
          <span>Panduan Lengkap Guru</span>
        </div>
        <h2 className="text-2xl font-bold text-white mb-3">Cara Menggunakan Google Form & Blogspot untuk Ujian Sekolah</h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          Kombinasi antara Google Form (mesin soal & penilaian otomatis), Google Sheets (database nilai real-time), dan Blogspot (portal antarmuka siswa ber-timer & anti-curang) adalah solusi CBT termurah, handal, dan tanpa biaya server bagi sekolah.
        </p>
      </div>

      {/* Step 1: Google Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-4 shadow-xl">
        <div className="flex items-center space-x-3">
          <span className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 font-bold flex items-center justify-center text-lg">1</span>
          <div>
            <h3 className="text-lg font-bold text-white">Menyiapkan Google Form (Mesin Soal & Kunci Jawaban)</h3>
            <p className="text-xs text-slate-400">Pusat penyimpanan soal pilihan ganda dan penilaian otomatis.</p>
          </div>
        </div>
        <div className="space-y-3 pl-13 text-sm text-slate-300">
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Buka <a href="https://forms.google.com" target="_blank" rel="noreferrer" className="text-blue-400 underline inline-flex items-center gap-1">Google Forms <ExternalLink className="w-3 h-3"/></a> dan buat formulir baru untuk ulangan.</span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Masuk ke menu <b>Setelan (Gear Icon)</b>, aktifkan opsi <b>Jadikan ini sebagai kuis</b> agar Google Form otomatis menilai jawaban siswa.</span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Wajibkan pertanyaan untuk <b>Nama Lengkap</b> dan <b>Nomor Induk Siswa (NIS)</b>.</span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Masukkan butir soal pilihan ganda, tetapkan Kunci Jawaban dan Poin (misalnya 20 poin per soal).</span>
          </p>
        </div>
      </div>

      {/* Step 2: Google Sheets */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-4 shadow-xl">
        <div className="flex items-center space-x-3">
          <span className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 font-bold flex items-center justify-center text-lg">2</span>
          <div>
            <h3 className="text-lg font-bold text-white">Menghubungkan ke Google Sheets (Database Rekap Nilai)</h3>
            <p className="text-xs text-slate-400">Menampung seluruh hasil pengerjaan siswa secara real-time.</p>
          </div>
        </div>
        <div className="space-y-3 pl-13 text-sm text-slate-300">
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Pada Google Form, pilih tab <b>Jawaban (Responses)</b> di bagian atas.</span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Klik ikon <b>Google Sheets hijau (Tautkan ke Sheets)</b> untuk membuat spreadsheet penampung nilai secara otomatis.</span>
          </p>
        </div>
      </div>

      {/* Step 3: Blogspot Integration */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-4 shadow-xl">
        <div className="flex items-center space-x-3">
          <span className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 font-bold flex items-center justify-center text-lg">3</span>
          <div>
            <h3 className="text-lg font-bold text-white">Integrasi ke Blogspot / Blogger (Antarmuka Portal Ujian)</h3>
            <p className="text-xs text-slate-400">Menyematkan form dengan Timer, Token, Fullscreen, dan Anti-Curang.</p>
          </div>
        </div>
        <div className="space-y-3 pl-13 text-sm text-slate-300">
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Gunakan menu <b>Generator Skrip Blogger</b> di aplikasi ini untuk menghasilkan kode HTML/JS otomatis berdasarkan ujian Anda.</span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Di Blogger Anda, buat Halaman atau Entri Baru, tempelkan skrip dalam mode <b>HTML</b>.</span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
            <span>Skrip secara otomatis menyembunyikan header/sidebar blog, menampilkan timer hitung mundur, meminta token rahasia, serta mendeteksi kecurangan (pindah tab & klik kanan).</span>
          </p>
        </div>
      </div>
    </div>
  );
};
