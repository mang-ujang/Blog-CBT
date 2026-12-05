import React, { useState, useEffect } from 'react';
import { Exam } from '../types';
import { generateBloggerHTMLSnippet, BloggerScriptMode } from '../utils/bloggerGenerator';
import { extractGoogleSheetId } from '../utils/googleFormApi';
import { questionHasAnswerKey } from '../utils/examScoring';
import { Copy, Check, Code, Sparkles, Image as ImageIcon, ShieldCheck, KeyRound, AlertTriangle } from 'lucide-react';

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

  const embeddedImageCount = currentExam
    ? currentExam.questions.filter(q => (q.imageUrl || '').startsWith('data:image/')).length
    : 0;
  const externalImageCount = currentExam
    ? currentExam.questions.filter(q => Boolean(q.imageUrl) && !(q.imageUrl || '').startsWith('data:image/')).length
    : 0;
  const totalQuestionsWithKey = currentExam
    ? currentExam.questions.filter(questionHasAnswerKey).length
    : 0;
  const mappedEntryCount = currentExam
    ? currentExam.questions.filter(q => Boolean(q.entryId)).length
    : 0;
  const mcQuestionCount = currentExam
    ? currentExam.questions.filter(q => q.type !== 'paragraph').length
    : 0;
  const hasRealSheetId = Boolean(currentExam && extractGoogleSheetId(currentExam.googleSheetUrl || ''));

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
              Ubah blog sekolah Anda menjadi aplikasi Ujian Berbasis Komputer (CBT) layar penuh tanpa header/sidebar, dilengkapi soal satu per satu (Sebelumnya/Berikutnya), acak nomor per siswa, nilai langsung setelah submit, cek 1x submit Google Sheets, dan tombol Tutup Ujian kembali ke login.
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
                Soal 1 per 1 &amp; Nilai Instan
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Menampilkan soal satu per satu + gambar tersemat permanen, acak nomor per siswa (Nomor Ujian), tampilan Nilai &amp; Jumlah Benar setelah Submit, cek 1x submit ke Google Sheets, serta tombol Tutup Ujian kembali ke login.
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
              Menyematkan Google Form asli ke Blogspot fullscreen tanpa header/sidebar, lengkap dengan Timer, Token, verifikasi 1x submit Google Sheets, dan tombol Tutup Ujian kembali ke login.
            </p>
          </button>
        </div>

        {/* Step by step installation guide */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-slate-950 border border-slate-800 p-5 rounded-xl">
            <span className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold mb-3">1</span>
            <h4 className="font-semibold text-white text-sm mb-1">Salin Kode Skrip</h4>
            <p className="text-xs text-slate-400">
              Klik tombol salin di bawah untuk menyalin kode HTML/JS/CSS lengkap yang telah disesuaikan dengan token, gambar soal, dan tautan Google Sheets ujian ini.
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

        {/* Readiness checklist banners */}
        {currentExam && (
          <div className="space-y-3 mb-6">
            {currentExam.formActionUrl || currentExam.googleSheetWebhookUrl?.trim() ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-xl text-xs text-emerald-300 space-y-1.5">
                <p className="font-bold text-emerald-400">
                  {currentExam.formActionUrl && currentExam.googleSheetWebhookUrl?.trim()
                    ? `✓ Jalur Ganda Aktif: Google Form (${mappedEntryCount}/${currentExam.questions.length} soal) + Simpan Langsung Google Sheets (Apps Script)`
                    : currentExam.googleSheetWebhookUrl?.trim()
                    ? '✓ Simpan Langsung ke Google Sheets (Apps Script) Aktif!'
                    : `✓ Tersinkronisasi dengan Google Form (${mappedEntryCount}/${currentExam.questions.length} soal memiliki kode kirim Google Form)`}
                </p>
                <p>
                  {currentExam.formActionUrl
                    ? `Skrip Blogger mengirim jawaban ke Google Form via formulir POST langsung${currentExam.collectsEmail ? ' (kolom Email siswa aktif)' : ''}. Pastikan di Setelan Google Form → Jawaban, opsi "Batasi ke 1 jawaban" & "Khusus organisasi" dalam keadaan MATI.`
                    : 'Hasil, nilai, dan jawaban siswa dari Blogspot akan langsung tersimpan otomatis ke baris baru Google Sheets Anda.'}
                </p>
              </div>
            ) : (
              <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl text-xs text-amber-300 space-y-1">
                <p className="font-bold text-amber-400">
                  ℹ️ Tujuan Simpan Jawaban Belum Dikonfigurasi untuk Ujian Ini
                </p>
                <p>
                  Buka <b>Dashboard Guru &rarr; Pengaturan &amp; Google Form</b>, lalu impor Google Form asli Anda atau pasang <b>URL Web App Google Apps Script</b> agar jawaban siswa otomatis tersimpan ke Google Form / Google Sheets.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Image embedding status */}
              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  externalImageCount > 0
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold mb-1 text-white">
                  {externalImageCount > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <span>Status Gambar Soal</span>
                </div>
                {externalImageCount > 0 ? (
                  <p className="text-amber-300 leading-relaxed">
                    Ada <b>{externalImageCount} gambar tautan eksternal</b> yang berisiko gagal tampil di Blogspot. Klik ulang <b>&quot;Ambil Soal dari Google Form&quot;</b> atau klik <b>&quot;Sematkan ke Blogspot&quot;</b> di tab Butir Soal.
                  </p>
                ) : embeddedImageCount > 0 ? (
                  <p className="text-emerald-300 leading-relaxed">
                    <b>{embeddedImageCount} gambar soal</b> sudah tersemat permanen langsung di dalam skrip Blogspot (pasti tampil di semua browser siswa).
                  </p>
                ) : (
                  <p className="text-slate-400 leading-relaxed">
                    Tidak ada gambar pada bank soal ini. Jika soal Google Form bergambar, tarik ulang soal agar gambar otomatis tersemat.
                  </p>
                )}
              </div>

              {/* Answer key status */}
              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  mcQuestionCount > 0 && totalQuestionsWithKey === 0
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold mb-1 text-white">
                  <KeyRound className={`w-4 h-4 shrink-0 ${totalQuestionsWithKey > 0 ? 'text-emerald-400' : 'text-amber-400'}`} />
                  <span>Nilai &amp; Jumlah Benar</span>
                </div>
                {totalQuestionsWithKey > 0 ? (
                  <p className="text-emerald-300 leading-relaxed">
                    <b>{totalQuestionsWithKey} soal</b> memiliki kunci jawaban. Setelah Submit, siswa langsung melihat <b>Nilai (0–100)</b> &amp; jumlah jawaban benar.
                  </p>
                ) : (
                  <p className="text-amber-300 leading-relaxed">
                    Kunci jawaban belum tersedia. Gunakan fitur <b>Impor Soal + Kunci Jawaban (Google Forms)</b> di Dashboard Guru dengan masuk akun Google, atau tandai kunci manual di tab <b>Butir Soal</b>.
                  </p>
                )}
              </div>

              {/* Google Sheets 1x-submit protection status */}
              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  hasRealSheetId
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold mb-1 text-white">
                  <ShieldCheck className={`w-4 h-4 shrink-0 ${hasRealSheetId ? 'text-emerald-400' : 'text-amber-400'}`} />
                  <span>Proteksi 1x Submit (Sheets)</span>
                </div>
                {hasRealSheetId ? (
                  <p className="text-emerald-300 leading-relaxed">
                    Aktif! Sebelum login, Blogspot otomatis mengecek Nomor Ujian di <b>Google Sheets</b>. Pastikan akses Sheet diatur ke <b>Siapa saja yang memiliki link &rarr; Pelihat</b>.
                  </p>
                ) : (
                  <p className="text-amber-300 leading-relaxed">
                    Link Google Sheets asli belum diisi di Dashboard Guru. Isi link Google Sheets agar siswa yang sudah submit tidak bisa login ulang dari perangkat lain.
                  </p>
                )}
              </div>
            </div>
          </div>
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
