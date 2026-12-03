import React from 'react';
import { BookOpen, Users, Code, ShieldCheck, GraduationCap, LayoutDashboard } from 'lucide-react';

interface NavbarProps {
  activeTab: 'teacher' | 'student' | 'generator' | 'guide';
  setActiveTab: (tab: 'teacher' | 'student' | 'generator' | 'guide') => void;
  examCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab, examCount }) => {
  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-50 shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center space-x-3">
            <div className="bg-gradient-to-tr from-blue-600 to-indigo-600 p-2.5 rounded-xl shadow-lg shadow-blue-500/20">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-blue-400 bg-clip-text text-transparent">
                CBT Master Sekolah
              </h1>
              <p className="text-xs text-slate-400">Google Form & Blogspot Integration Suite</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center space-x-1 bg-slate-800/80 p-1.5 rounded-xl border border-slate-700/60">
            <button
              onClick={() => setActiveTab('teacher')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'teacher'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard Guru</span>
              <span className="ml-1 bg-blue-500/30 text-blue-200 text-xs px-1.5 py-0.5 rounded-full">
                {examCount}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('student')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'student'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Simulator Siswa (CBT)</span>
            </button>

            <button
              onClick={() => setActiveTab('generator')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'generator'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <Code className="w-4 h-4" />
              <span>Generator Skrip Blogger</span>
            </button>

            <button
              onClick={() => setActiveTab('guide')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'guide'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Panduan & Tutorial</span>
            </button>
          </nav>

          <div className="flex items-center space-x-3">
            <div className="hidden lg:flex items-center space-x-1.5 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full text-xs font-medium text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Anti-Curang & Timer Aktif</span>
            </div>
          </div>
        </div>

        {/* Mobile Navbar */}
        <div className="md:hidden flex items-center justify-around py-2 border-t border-slate-800 text-xs">
          <button
            onClick={() => setActiveTab('teacher')}
            className={`flex flex-col items-center p-2 rounded-lg ${activeTab === 'teacher' ? 'text-blue-400 font-bold' : 'text-slate-400'}`}
          >
            <LayoutDashboard className="w-4 h-4 mb-1" />
            Guru
          </button>
          <button
            onClick={() => setActiveTab('student')}
            className={`flex flex-col items-center p-2 rounded-lg ${activeTab === 'student' ? 'text-blue-400 font-bold' : 'text-slate-400'}`}
          >
            <Users className="w-4 h-4 mb-1" />
            Siswa
          </button>
          <button
            onClick={() => setActiveTab('generator')}
            className={`flex flex-col items-center p-2 rounded-lg ${activeTab === 'generator' ? 'text-blue-400 font-bold' : 'text-slate-400'}`}
          >
            <Code className="w-4 h-4 mb-1" />
            Skrip Blogger
          </button>
          <button
            onClick={() => setActiveTab('guide')}
            className={`flex flex-col items-center p-2 rounded-lg ${activeTab === 'guide' ? 'text-blue-400 font-bold' : 'text-slate-400'}`}
          >
            <BookOpen className="w-4 h-4 mb-1" />
            Panduan
          </button>
        </div>
      </div>
    </header>
  );
};
