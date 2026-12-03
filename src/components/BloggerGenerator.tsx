import React, { useState, useEffect } from 'react';
import { Exam } from '../types';
import { generateBloggerHTMLSnippet, BloggerScriptMode } from '../utils/bloggerGenerator';
import { Copy, Check, Code, Sparkles } from 'lucide-react';

interface BloggerGeneratorProps {
  exams: Exam[];
  selectedExamForGen: Exam | null;
}

export const BloggerGenerator: React.FC<BloggerGeneratorProps> = ({ exams, selectedExamForGen }) => {
  const [selectedExamId, setSelectedExamId] = useState<string>(selectedExamForGen?.id || exams[0]?.id || '');
  const [scriptMode, setScriptMode] = useState<BloggerScriptMode>('cbt-native');
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (selectedExamForGen?.id) {
      setSelectedExamId(selectedExamForGen.id);
    }
  }, [selectedExamForGen]);

  const currentExam = exams.find(e => e.id === selectedExamId) || exams[0];
  const snippet = currentExam ? generateBloggerHTMLSnippet(currentExam, scriptMode) : '';

  const handleCopy = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8 mb-8 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center space-x-2 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-1">
              <Sparkles className="w-4 h-4" />
              <span>Blogger &amp; Blogspot Integration Suite</span>
            </div>
            <h2 className="text-2xl font-bold text-white">Generator Skrip CBT Blogspot</h2>
            <p className="text-sm text-slate-400 mt-1">
              Ubah blog sekolah Anda menjadi aplikasi Ujian Berbasis Komputer (CBT) layar penuh tanpa header/sidebar, dilengkapi soal satu per satu (Sebelumnya/Berikutnya), acak nomor per siswa, Timer, Token, dan Anti-Curang.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-2">
              Pilih Ujian untuk Digenerate
            </label>
            <select
              value={selectedExamId}
              onChange={e => setSelectedExamId(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 min-w-[280px]"
            >
              {exams.map(ex => (
                <option key={ex.id} value={ex.id}>
                  {ex.subject} - {ex.title} ({ex.className})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setScriptMode('cbt-native')}
            className={`text-left p-4 rounded-xl border transition-all ${
              scriptMode === 'cbt-native'
                ? 'bg-blue-600/15 border-blue-500 text-white shadow-md shadow-blue-600/10'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold text-sm">Mode CBT Interaktif (Rekomendasi)</span>
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-semibold">
                Soal 1 per 1 &amp; Acak NIS
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Menampilkan soal satu per satu dengan tombol Sebelumnya &amp; Berikutnya, acak nomor soal unik per siswa (NIS), submit 1x, tombol Keluar Ujian, dan bebas error Refused to Connect.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setScriptMode('google-form')}
            className={`text-left p-4 rounded-xl border transition-all ${
              scriptMode === 'google-form'
                ? 'bg-blue-600/15 border-blue-500 text-white shadow-md shadow-blue-600/10'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold text-sm">Mode Embed Google Form Iframe</span>
              <span className="text-[11px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-semibold">
                Google Form + Sheets
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Menyematkan Google Form asli ke Blogspot fullscreen tanpa header/sidebar, lengkap dengan Timer, Token, kunci submit 1x, dan tombol Keluar Ujian.
            </p>
          </button>
        </div>

        {/* Step by step installation guide */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-slate-950 border border-slate-800 p-5 rounded-xl">
            <span className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold mb-3">1</span>
            <h4 className="font-semibold text-white text-sm mb-1">Salin Kode Skrip</h4>
            <p className="text-xs text-slate-400">
              Klik tombol salin di bawah untuk menyalin kode HTML/JS/CSS lengkap yang telah disesuaikan dengan token dan bank soal ujian ini.
            </p>
          </div>
          <div className="bg-slate-950 border border-slate-800 p-5 rounded-xl">
            <span className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold mb-3">2</span>
            <h4 className="font-semibold text-white text-sm mb-1">Buat Entri / Halaman Blog</h4>
            <p className="text-xs text-slate-400">
              Buka dashboard Blogger Anda, buat <b>Entri Baru</b> atau <b>Halaman Baru</b>, lalu ubah mode editor ke <b>Tampilan HTML</b> (bukan Tulis).
            </p>
          </div>
          <div className="bg-slate-950 border border-slate-800 p-5 rounded-xl">
            <span className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold mb-3">3</span>
            <h4 className="font-semibold text-white text-sm mb-1">Tempel &amp; Publikasikan</h4>
            <p className="text-xs text-slate-400">
              Tempel kode ke editor HTML Blogspot, publikasikan, dan bagikan link blog ke siswa untuk memulai ujian dengan aman.
            </p>
          </div>
        </div>

        {/* Google Form Sync Status Banner */}
        {currentExam && (
          currentExam.formActionUrl ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-xl mb-6 text-xs text-emerald-300 space-y-1">
              <p className="font-bold text-emerald-400">
                ✓ Tersinkronisasi dengan Google Form ({currentExam.questions.length} butir soal siap pakai)
              </p>
              <p>
                Skrip Blogger di bawah sudah memuat seluruh soal dari Google Form Anda beserta endpoint pengiriman otomatis ke Google Form &amp; Google Sheets.
              </p>
            </div>
          ) : (
            <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl mb-6 text-xs text-amber-300 space-y-1">
              <p className="font-bold text-amber-400">
                ℹ️ Soal Google Form Belum Ditarik untuk Ujian Ini
              </p>
              <p>
                Buka <b>Dashboard Guru &rarr; Pengaturan &amp; Google Form</b>, tempel tautan Google Form asli Anda lalu klik tombol <b>&quot;Ambil Soal dari Google Form&quot;</b> agar seluruh soal asli otomatis masuk ke skrip Blogspot dan jawaban siswa terkirim langsung ke Google Sheets.
              </p>
            </div>
          )
        )}

        {/* Troubleshooting Box for Refused to Connect */}
        {scriptMode === 'google-form' && (
          <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl mb-6 text-xs text-amber-300 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-amber-400">
              <span>⚠️</span> Tips Google Form (Soal 1 per 1 &amp; Acak Urutan):
            </p>
            <p>1. Pastikan URL Google Form di pengaturan ujian berakhiran <code className="bg-slate-950 px-1 py-0.5 rounded text-amber-200">?embedded=true</code>.</p>
            <p>2. Di Google Form, buka <b>Setelan &rarr; Presentasi &rarr; Acak urutan pertanyaan</b>, dan gunakan fitur <b>Tambahkan Bagian (Section)</b> per soal jika ingin tampil satu per satu di Google Form.</p>
          </div>
        )}

        {/* Code Box Header */}
        <div className="flex items-center justify-between bg-slate-950 px-4 py-3 border border-slate-800 rounded-t-xl">
          <div className="flex items-center space-x-2 text-xs font-mono text-slate-400">
            <Code className="w-4 h-4 text-blue-400" />
            <span>
              Skrip Blogspot — {scriptMode === 'cbt-native' ? 'Mode CBT 1 per 1 & Acak per Siswa' : 'Mode Embed Google Form'}
            </span>
          </div>
          <button
            onClick={handleCopy}
            className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Berhasil Disalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Salin Kode Skrip</span>
              </>
            )}
          </button>
        </div>

        {/* Code Textarea / Viewer */}
        <div className="relative">
          <textarea
            readOnly
            value={snippet}
            className="w-full h-96 bg-slate-950/80 border-x border-b border-slate-800 rounded-b-xl p-4 font-mono text-xs text-slate-300 focus:outline-none resize-none leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
};
