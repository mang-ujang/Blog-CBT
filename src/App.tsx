import React, { useState } from 'react';
import { Exam } from './types';
import { initialExams } from './mockData';
import { Navbar } from './components/Navbar';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentPortal } from './components/StudentPortal';
import { BloggerGenerator } from './components/BloggerGenerator';
import { GuideSection } from './components/GuideSection';

export default function App() {
  const [exams, setExams] = useState<Exam[]>(initialExams);
  const [activeTab, setActiveTab] = useState<'teacher' | 'student' | 'generator' | 'guide'>('teacher');
  const [selectedExamForGen, setSelectedExamForGen] = useState<Exam | null>(initialExams[0] || null);
  const [selectedExamForSim, setSelectedExamForSim] = useState<Exam | null>(initialExams[0] || null);

  const handleUpdateExam = (updatedExam: Exam) => {
    setExams(prev => prev.map(e => (e.id === updatedExam.id ? updatedExam : e)));
  };

  const handleSelectExamForGenerator = (exam: Exam) => {
    handleUpdateExam(exam);
    setSelectedExamForGen(exam);
    setActiveTab('generator');
  };

  const handleSelectExamForSimulator = (exam: Exam) => {
    handleUpdateExam(exam);
    setSelectedExamForSim(exam);
    setActiveTab('student');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-blue-600 selection:text-white pb-16">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        examCount={exams.length}
      />

      <main className="transition-all">
        {activeTab === 'teacher' && (
          <TeacherDashboard
            exams={exams}
            setExams={setExams}
            onSelectExamForGenerator={handleSelectExamForGenerator}
            onSelectExamForSimulator={handleSelectExamForSimulator}
          />
        )}

        {activeTab === 'student' && (
          <StudentPortal
            exams={exams}
            selectedExamForSim={selectedExamForSim}
            onUpdateExam={handleUpdateExam}
          />
        )}

        {activeTab === 'generator' && (
          <BloggerGenerator
            exams={exams}
            selectedExamForGen={selectedExamForGen}
          />
        )}

        {activeTab === 'guide' && (
          <GuideSection />
        )}
      </main>
    </div>
  );
}
