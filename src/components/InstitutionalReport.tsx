import React, { useMemo, useState } from 'react';
import { SurveyResponse, Question, Language } from '../types';
import { sections, initialFaculties, initialPrograms } from '../data/seedData';
import { calculateStats } from '../lib/dbUtils';
import { getScoreInterpretation } from './AdminDashboard';
import {
  BookOpen,
  Printer,
  FileText,
  Copy,
  CheckCircle,
  AlertTriangle,
  TrendingUp,
  Target,
  MessageSquareQuote,
  Users,
  Award,
  Building2,
  Compass,
  Eye,
  Database
} from 'lucide-react';

interface InstitutionalReportProps {
  responses: SurveyResponse[];
  questions: Question[];
  academicYear: string;
  currentLanguage: Language;
  onNotify: (text: string, type?: 'success' | 'error') => void;
}

const SECTION_RECOMMENDATIONS: Record<number, { th: string; en: string }> = {
  1: {
    th: 'ควรจัดประชุมทบทวนและปรับปรุงโครงสร้างหลักสูตรร่วมกับผู้ทรงคุณวุฒิภายนอกและผู้ใช้บัณฑิตอย่างสม่ำเสมอ พร้อมเชื่อมโยงผลลัพธ์การเรียนรู้ (PLOs/CLOs) ให้ทันต่อการเปลี่ยนแปลงของตลาดแรงงาน',
    en: 'Convene regular curriculum review panels with industry experts and employers to align program learning outcomes (PLOs/CLOs) with evolving labor market demands.'
  },
  2: {
    th: 'ควรส่งเสริมการออกแบบกิจกรรมการเรียนรู้เชิงรุก (Active Learning) การประยุกต์ใช้เทคโนโลยีดิจิทัลและ AI ในการสอน รวมถึงพัฒนาระบบการวัดและประเมินผลที่สะท้อนสมรรถนะผู้เรียนอย่างแท้จริง',
    en: 'Promote active learning pedagogies, digital/AI integration in teaching, and competency-based assessment rubrics that authentically measure student outcomes.'
  },
  3: {
    th: 'ควรปรับปรุงช่องทางการสื่อสาร การรับฟังข้อร้องเรียน และระบบบริการสนับสนุนอาจารย์ให้มีความคล่องตัว รวดเร็ว และมีกลไกติดตามความคืบหน้าอย่างโปร่งใสชัดเจน',
    en: 'Streamline communication channels, faculty feedback/complaint resolution workflows, and transparent tracking mechanisms for academic service requests.'
  },
  4: {
    th: 'ควรทบทวนภาระงานสอนและงานบริหารของคณาจารย์ให้เกิดความสมดุล สนับสนุนทุนพัฒนาศักยภาพทางวิชาการ วิจัย และการขอกำหนดตำแหน่งทางวิชาการอย่างเป็นระบบ',
    en: 'Review teaching and administrative workload balance while expanding structured support for faculty research, professional development, and academic rank progression.'
  },
  5: {
    th: 'ควรเร่งยกระดับความพร้อมของห้องเรียนอัจฉริยะ โครงสร้างพื้นฐานด้านเทคโนโลยีสารสนเทศ ระบบ LMS และทรัพยากรการเรียนรู้ให้เพียงพอและเสถียรต่อการจัดการเรียนการสอน',
    en: 'Prioritize upgrades to smart classroom equipment, IT network reliability, LMS performance, and digital learning resources to fully support instruction.'
  }
};

export default function InstitutionalReport({
  responses,
  questions,
  academicYear,
  currentLanguage,
  onNotify
}: InstitutionalReportProps) {
  const isTH = currentLanguage === 'TH';
  const [selectedFaculty, setSelectedFaculty] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [previewMode, setPreviewMode] = useState<'auto' | 'live' | 'sample'>('auto');

  const isShowingSample = previewMode === 'sample' || (previewMode === 'auto' && responses.length === 0);

  // Build deterministic realistic sample responses for report preview (never written to Firestore)
  const sampleResponses = useMemo<SurveyResponse[]>(() => {
    const sampleRoles: Array<'Leader' | 'Regular' | 'Teacher'> = ['Leader', 'Regular', 'Teacher'];
    const sampleStrengths = [
      'หลักสูตรมีความทันสมัย สอดคล้องกับความต้องการของตลาดแรงงานดิจิทัล และเปิดโอกาสให้นักศึกษาได้ทำโครงงานจริงร่วมกับภาคอุตสาหกรรม',
      'คณาจารย์มีความเชี่ยวชาญเฉพาะทางและให้ความร่วมมือในการพัฒนาการเรียนการสอนเชิงรุก (Active Learning) เป็นอย่างดี',
      'ระบบอาจารย์ที่ปรึกษาและการดูแลช่วยเหลือนักศึกษามีความใกล้ชิด ทำให้ติดตามผลการเรียนได้รวดเร็ว',
      'มีการบูรณาการเครื่องมือ AI และเทคโนโลยีดิจิทัลเข้าสู่รายวิชาได้อย่างเหมาะสมและเป็นรูปธรรม',
      'กระบวนการทวนสอบผลลัพธ์การเรียนรู้ (OBE) และการประเมินผลมีความชัดเจนโปร่งใส'
    ];
    const sampleImprovements = [
      'ควรเพิ่มความเสถียรของสัญญาณอินเทอร์เน็ตและอุปกรณ์โสตทัศนูปกรณ์ในห้องปฏิบัติการบางอาคาร',
      'อยากให้ลดภาระงานเอกสารด้านประกันคุณภาพที่ไม่จำเป็น เพื่อให้อาจารย์มีเวลาเตรียมการสอนและทำวิจัยมากขึ้น',
      'ควรจัดสรรงบประมาณสนับสนุนซอฟต์แวร์เฉพาะทางและการอบรมทักษะ AI ใหม่อย่างต่อเนื่องทุกภาคการศึกษา'
    ];
    const sampleComments = [
      'ขอขอบคุณสำนักประกันคุณภาพและผู้บริหารคณะที่รับฟังความคิดเห็นและนำไปปรับปรุงอย่างต่อเนื่อง',
      'ควรจัดเวทีแลกเปลี่ยนเรียนรู้ (KM) ด้านการสอนระหว่างคณะวิชาเป็นประจำทุกภาคการศึกษา'
    ];

    // Pick diverse faculties from initialFaculties that have programs
    const facWithProgs = initialFaculties
      .map(fac => ({
        fac,
        progs: initialPrograms.filter(p => p.facultyId === fac.id)
      }))
      .filter(x => x.progs.length > 0);

    const records: SurveyResponse[] = [];
    const targetFacs = facWithProgs.slice(0, 6);

    targetFacs.forEach(({ fac, progs }, fIdx) => {
      // Generate 5 sample records per faculty (30 total)
      for (let i = 0; i < 5; i++) {
        const prog = progs[i % progs.length];
        const role = sampleRoles[(fIdx + i) % sampleRoles.length];
        const ratings: Record<string, number> = {};

        questions.forEach((q, qIdx) => {
          // Realistic distribution across sections: Sec 1 & 2 higher (4-5), Sec 3 & 5 slightly lower (3-4)
          let base = 4;
          if (q.section === 1 || q.section === 2) {
            base = (i + qIdx) % 3 === 0 ? 5 : 4;
          } else if (q.section === 4) {
            base = (i + qIdx) % 4 === 0 ? 5 : 4;
          } else {
            base = (i + qIdx) % 4 === 0 ? 3 : 4;
          }
          if (i === 4 && q.section === 5 && q.order === 1) base = 3;
          ratings[q.id] = base;
        });

        const isDissatisfied = fIdx === 2 && i === 4; // 1 out of 30 (~3.3%) dissatisfied for realistic Q6 split
        records.push({
          id: `sample_${fac.id}_${i}`,
          userId: `sample_user_${fIdx}_${i}`,
          userEmail: 'sample.preview@bu.ac.th',
          timestamp: Date.now() - i * 86400000,
          academicYear: academicYear || '2568',
          educationLevel: prog.educationLevel || 'Bachelor',
          facultyId: fac.id,
          facultyNameTH: fac.nameTH,
          facultyNameEN: fac.nameEN,
          programId: prog.id,
          programNameTH: prog.nameTH,
          programNameEN: prog.nameEN,
          majorId: `${prog.id}_m1`,
          majorNameTH: prog.nameTH,
          majorNameEN: prog.nameEN,
          respondentType: role,
          isNewTeacher: false,
          ratings,
          overallSatisfactionChoice: isDissatisfied ? 'dissatisfied' : 'satisfied',
          overallSatisfactionLevel: isDissatisfied ? 2 : (i % 2 === 0 ? 5 : 4),
          strengths: i < 2 ? sampleStrengths[(fIdx + i) % sampleStrengths.length] : '',
          improvements: i === 1 || i === 4 ? sampleImprovements[(fIdx + i) % sampleImprovements.length] : '',
          comments: i === 0 ? sampleComments[fIdx % sampleComments.length] : ''
        });
      }
    });

    return records;
  }, [questions, academicYear]);

  // Ensure if user selects a specific faculty in Sample Preview that wasn't in the top 6, we synthesize preview records for it too
  const activeDataset = useMemo(() => {
    if (!isShowingSample) return responses;

    if (selectedFaculty !== 'all' && !sampleResponses.some(r => r.facultyId === selectedFaculty)) {
      const fac = initialFaculties.find(f => f.id === selectedFaculty);
      const progs = initialPrograms.filter(p => p.facultyId === selectedFaculty);
      if (fac && progs.length > 0) {
        const roles: Array<'Leader' | 'Regular' | 'Teacher'> = ['Leader', 'Regular', 'Teacher'];
        const extra: SurveyResponse[] = progs.slice(0, 5).map((prog, idx) => {
          const ratings: Record<string, number> = {};
          questions.forEach((q, qIdx) => {
            ratings[q.id] = q.section === 1 || q.section === 2 ? ((idx + qIdx) % 2 === 0 ? 5 : 4) : ((idx + qIdx) % 3 === 0 ? 3 : 4);
          });
          return {
            id: `sample_extra_${idx}`,
            userId: `sample_extra_${idx}`,
            userEmail: 'sample.preview@bu.ac.th',
            timestamp: Date.now(),
            academicYear: academicYear || '2568',
            educationLevel: prog.educationLevel || 'Bachelor',
            facultyId: fac.id,
            facultyNameTH: fac.nameTH,
            facultyNameEN: fac.nameEN,
            programId: prog.id,
            programNameTH: prog.nameTH,
            programNameEN: prog.nameEN,
            majorId: `${prog.id}_m1`,
            majorNameTH: prog.nameTH,
            majorNameEN: prog.nameEN,
            respondentType: roles[idx % 3],
            isNewTeacher: false,
            ratings,
            overallSatisfactionChoice: 'satisfied',
            overallSatisfactionLevel: idx % 2 === 0 ? 5 : 4,
            strengths: idx === 0 ? 'การบริหารหลักสูตรและการประสานงานกับภาคอุตสาหกรรมมีความเข้มแข็ง' : '',
            improvements: idx === 1 ? 'ควรเพิ่มอุปกรณ์สนับสนุนการเรียนการสอนในห้องปฏิบัติการ' : '',
            comments: ''
          };
        });
        return [...sampleResponses, ...extra];
      }
    }
    return sampleResponses;
  }, [isShowingSample, responses, sampleResponses, selectedFaculty, questions, academicYear]);

  // Build faculty dropdown options combining seed faculties and any extra faculty found in active dataset
  const facultyOptions = useMemo(() => {
    const map = new Map<string, { id: string; nameTH: string; nameEN: string; count: number }>();
    initialFaculties.forEach(f => {
      map.set(f.id, { id: f.id, nameTH: f.nameTH, nameEN: f.nameEN, count: 0 });
    });
    activeDataset.forEach(r => {
      const existing = map.get(r.facultyId);
      if (existing) {
        existing.count++;
      } else {
        map.set(r.facultyId, {
          id: r.facultyId,
          nameTH: r.facultyNameTH || r.facultyId,
          nameEN: r.facultyNameEN || r.facultyId,
          count: 1
        });
      }
    });
    return Array.from(map.values());
  }, [activeDataset]);

  // Filtered dataset for the report
  const filteredResponses = useMemo(() => {
    return activeDataset.filter(r => {
      if (selectedFaculty !== 'all' && r.facultyId !== selectedFaculty) return false;
      if (selectedLevel !== 'all' && r.educationLevel !== selectedLevel) return false;
      return true;
    });
  }, [activeDataset, selectedFaculty, selectedLevel]);

  const scopeTitle = useMemo(() => {
    if (selectedFaculty === 'all') {
      return isTH ? 'ภาพรวมทุกคณะวิชา (มหาวิทยาลัยกรุงเทพ)' : 'University-Wide Overview (All Faculties)';
    }
    const found = facultyOptions.find(f => f.id === selectedFaculty);
    return found ? (isTH ? found.nameTH : found.nameEN) : selectedFaculty;
  }, [selectedFaculty, facultyOptions, isTH]);

  const levelTitle = useMemo(() => {
    if (selectedLevel === 'all') return isTH ? 'ทุกระดับการศึกษา' : 'All Degree Levels';
    if (selectedLevel === 'Bachelor') return isTH ? 'ระดับปริญญาตรี' : 'Bachelor Degree';
    if (selectedLevel === 'Master') return isTH ? 'ระดับปริญญาโท' : 'Master Degree';
    return isTH ? 'ระดับปริญญาเอก' : 'Doctorate Degree';
  }, [selectedLevel, isTH]);

  const reportDateLabel = useMemo(() => {
    return new Date().toLocaleDateString(isTH ? 'th-TH' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }, [isTH]);

  // Quantitative analytics on filtered dataset
  const analytics = useMemo(() => {
    const n = filteredResponses.length;

    // Role breakdown
    const roles = { Leader: 0, Regular: 0, Teacher: 0 };
    const degreeCounts = { Bachelor: 0, Master: 0, Doctorate: 0 };
    const unitMap: Record<string, { name: string; count: number; scoreSum: number; scoreCount: number }> = {};

    // Question 6 breakdown
    let q6Satisfied = 0;
    let q6Dissatisfied = 0;
    const q6SatisfiedLevels: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    const q6DissatisfiedLevels: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

    // Qualitative comments
    const strengthsList: { text: string; meta: string }[] = [];
    const improvementsList: { text: string; meta: string }[] = [];
    const commentsList: { text: string; meta: string }[] = [];

    const roleLabel = (type: string) => {
      if (type === 'Leader') return isTH ? 'อาจารย์ผู้รับผิดชอบหลักสูตร' : 'Program Director';
      if (type === 'Regular') return isTH ? 'อาจารย์ประจำหลักสูตร' : 'Curriculum Faculty';
      return isTH ? 'อาจารย์ผู้สอน' : 'Instructor';
    };

    filteredResponses.forEach(r => {
      if (roles[r.respondentType] !== undefined) roles[r.respondentType]++;
      if (degreeCounts[r.educationLevel] !== undefined) degreeCounts[r.educationLevel]++;

      // Group by Faculty when viewing all, or by Program when viewing a single Faculty
      const unitKey = selectedFaculty === 'all' ? r.facultyId : r.programId;
      const unitName = selectedFaculty === 'all'
        ? (isTH ? r.facultyNameTH : r.facultyNameEN)
        : (isTH ? r.programNameTH : r.programNameEN);

      if (!unitMap[unitKey]) {
        unitMap[unitKey] = { name: unitName || unitKey, count: 0, scoreSum: 0, scoreCount: 0 };
      }
      unitMap[unitKey].count++;

      const ratingVals = (Object.values(r.ratings || {}) as number[]).filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 5);
      if (ratingVals.length > 0) {
        const avg = ratingVals.reduce((a, b) => a + b, 0) / ratingVals.length;
        unitMap[unitKey].scoreSum += avg;
        unitMap[unitKey].scoreCount++;
      }

      if (r.overallSatisfactionChoice === 'satisfied') {
        q6Satisfied++;
        if (r.overallSatisfactionLevel && r.overallSatisfactionLevel >= 1 && r.overallSatisfactionLevel <= 5) {
          q6SatisfiedLevels[r.overallSatisfactionLevel]++;
        }
      } else if (r.overallSatisfactionChoice === 'dissatisfied') {
        q6Dissatisfied++;
        if (r.overallSatisfactionLevel && r.overallSatisfactionLevel >= 1 && r.overallSatisfactionLevel <= 5) {
          q6DissatisfiedLevels[r.overallSatisfactionLevel]++;
        }
      }

      const tag = `${isTH ? r.programNameTH : r.programNameEN} • ${roleLabel(r.respondentType)}`;
      if (r.strengths && r.strengths.trim()) {
        strengthsList.push({ text: r.strengths.trim(), meta: tag });
      }
      if (r.improvements && r.improvements.trim()) {
        improvementsList.push({ text: r.improvements.trim(), meta: tag });
      }
      if (r.comments && r.comments.trim()) {
        commentsList.push({ text: r.comments.trim(), meta: tag });
      }
    });

    // Per-question stats
    const questionStats = questions.map(q => {
      const vals: number[] = [];
      filteredResponses.forEach(r => {
        const v = r.ratings?.[q.id];
        if (v !== undefined && v >= 1 && v <= 5) vals.push(v);
      });
      const { mean, sd } = calculateStats(vals);
      return {
        ...q,
        count: vals.length,
        mean,
        sd
      };
    });

    // Per-section stats
    const allRatingsFlat: number[] = [];
    const sectionStatsRaw = sections.map(sec => {
      const secQuests = questionStats.filter(q => q.section === sec.id);
      const secRatings: number[] = [];
      filteredResponses.forEach(r => {
        secQuests.forEach(q => {
          const v = r.ratings?.[q.id];
          if (v !== undefined && v >= 1 && v <= 5) {
            secRatings.push(v);
            allRatingsFlat.push(v);
          }
        });
      });
      const { mean, sd } = calculateStats(secRatings);
      return {
        id: sec.id,
        titleTH: sec.titleTH,
        titleEN: sec.titleEN,
        questionCount: secQuests.length,
        mean,
        sd
      };
    });

    // Rank sections by mean descending
    const sortedMeans = [...sectionStatsRaw]
      .filter(s => s.mean > 0)
      .sort((a, b) => b.mean - a.mean);

    const sectionStats = sectionStatsRaw.map(sec => {
      const rankIdx = sortedMeans.findIndex(x => x.id === sec.id);
      return {
        ...sec,
        rank: rankIdx >= 0 ? rankIdx + 1 : null
      };
    });

    const overallStats = calculateStats(allRatingsFlat);

    // Top 3 strengths & Top 3 areas for improvement
    const scoredQuestions = questionStats.filter(q => q.count > 0);
    const topStrengths = [...scoredQuestions].sort((a, b) => b.mean - a.mean).slice(0, 3);
    const topImprovements = [...scoredQuestions].sort((a, b) => a.mean - b.mean).slice(0, 3);

    const unitBreakdown = Object.values(unitMap)
      .map(u => ({
        name: u.name,
        count: u.count,
        pct: n > 0 ? Number(((u.count / n) * 100).toFixed(1)) : 0,
        mean: u.scoreCount > 0 ? Number((u.scoreSum / u.scoreCount).toFixed(2)) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const q6Total = q6Satisfied + q6Dissatisfied;
    const q6SatisfiedPct = q6Total > 0 ? Number(((q6Satisfied / q6Total) * 100).toFixed(1)) : 0;
    const q6DissatisfiedPct = q6Total > 0 ? Number(((q6Dissatisfied / q6Total) * 100).toFixed(1)) : 0;

    // Identify highest and lowest dimensions
    const highestSection = sortedMeans[0] || null;
    const lowestSection = sortedMeans[sortedMeans.length - 1] || null;

    // Priority dimensions needing action (lowest 2 dimensions or any < 3.51)
    const prioritySections = [...sortedMeans].reverse().slice(0, 2);

    return {
      n,
      roles,
      degreeCounts,
      unitBreakdown,
      sectionStats,
      overallMean: overallStats.mean,
      overallSD: overallStats.sd,
      highestSection,
      lowestSection,
      prioritySections,
      topStrengths,
      topImprovements,
      q6: {
        total: q6Total,
        satisfied: q6Satisfied,
        dissatisfied: q6Dissatisfied,
        satisfiedPct: q6SatisfiedPct,
        dissatisfiedPct: q6DissatisfiedPct,
        satisfiedLevels: q6SatisfiedLevels,
        dissatisfiedLevels: q6DissatisfiedLevels
      },
      qualitative: {
        strengths: strengthsList,
        improvements: improvementsList,
        comments: commentsList
      }
    };
  }, [filteredResponses, questions, selectedFaculty, isTH]);

  const overallInterp = getScoreInterpretation(analytics.overallMean, isTH);

  // Plain-text Executive Summary generator for Copy to Clipboard
  const buildExecutiveSummaryText = () => {
    const lines: string[] = [];
    if (isTH) {
      lines.push(`รายงานวิจัยสถาบัน (Executive Summary): ${scopeTitle}`);
      lines.push(`ปีการศึกษา ${academicYear || '2568'} | ระดับ: ${levelTitle} | วันที่ออกรายงาน: ${reportDateLabel}`);
      lines.push(`==================================================`);
      lines.push(`1. บทสรุปผู้บริหาร`);
      lines.push(`- กลุ่มตัวอย่างผู้ตอบแบบสำรวจทั้งหมด ${analytics.n} คน (อาจารย์ผู้รับผิดชอบหลักสูตร ${analytics.roles.Leader} คน, อาจารย์ประจำหลักสูตร ${analytics.roles.Regular} คน, อาจารย์ผู้สอน ${analytics.roles.Teacher} คน)`);
      lines.push(`- ค่าเฉลี่ยความพึงพอใจภาพรวมทั้ง 5 ด้าน อยู่ที่ ${analytics.overallMean.toFixed(2)} (S.D. = ${analytics.overallSD.toFixed(2)}) อยู่ในระดับ "${overallInterp.label}"`);
      if (analytics.q6.total > 0) {
        lines.push(`- ความพึงพอใจโดยรวม (ข้อ 6): มีความพึงพอใจ ${analytics.q6.satisfied} คน (${analytics.q6.satisfiedPct}%) | ไม่มีความพึงพอใจ ${analytics.q6.dissatisfied} คน (${analytics.q6.dissatisfiedPct}%)`);
      }
      if (analytics.highestSection) {
        lines.push(`- ด้านที่มีความพึงพอใจสูงสุด: ด้านที่ ${analytics.highestSection.id} ${analytics.highestSection.titleTH} (X̄ = ${analytics.highestSection.mean.toFixed(2)})`);
      }
      if (analytics.lowestSection) {
        lines.push(`- ด้านที่ควรพัฒนาลำดับแรก: ด้านที่ ${analytics.lowestSection.id} ${analytics.lowestSection.titleTH} (X̄ = ${analytics.lowestSection.mean.toFixed(2)})`);
      }
      lines.push(`\n2. สรุปค่าเฉลี่ยรายด้าน`);
      analytics.sectionStats.forEach(s => {
        const interp = getScoreInterpretation(s.mean, true);
        lines.push(`- ด้านที่ ${s.id} ${s.titleTH}: X̄ = ${s.mean.toFixed(2)}, S.D. = ${s.sd.toFixed(2)} (${interp.label})`);
      });
      lines.push(`\n3. ข้อเสนอแนะเชิงนโยบาย`);
      analytics.prioritySections.forEach((sec, idx) => {
        lines.push(`${idx + 1}. [ด้านที่ ${sec.id} ${sec.titleTH}] ${SECTION_RECOMMENDATIONS[sec.id]?.th || ''}`);
      });
    } else {
      lines.push(`Institutional Research Executive Summary: ${scopeTitle}`);
      lines.push(`Academic Year ${academicYear || '2568'} | Level: ${levelTitle} | Date: ${reportDateLabel}`);
      lines.push(`==================================================`);
      lines.push(`1. Executive Summary`);
      lines.push(`- Total Respondents: n = ${analytics.n} (Program Directors: ${analytics.roles.Leader}, Curriculum Faculty: ${analytics.roles.Regular}, Instructors: ${analytics.roles.Teacher})`);
      lines.push(`- Overall Composite QA Mean (5 Dimensions): ${analytics.overallMean.toFixed(2)} (S.D. = ${analytics.overallSD.toFixed(2)}) - Level: ${overallInterp.label}`);
      if (analytics.q6.total > 0) {
        lines.push(`- Overall Satisfaction (Q6): Satisfied ${analytics.q6.satisfied} (${analytics.q6.satisfiedPct}%) | Dissatisfied ${analytics.q6.dissatisfied} (${analytics.q6.dissatisfiedPct}%)`);
      }
      lines.push(`\n2. Dimension Breakdown`);
      analytics.sectionStats.forEach(s => {
        const interp = getScoreInterpretation(s.mean, false);
        lines.push(`- Dimension ${s.id} (${s.titleEN}): Mean = ${s.mean.toFixed(2)}, S.D. = ${s.sd.toFixed(2)} (${interp.label})`);
      });
    }
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildExecutiveSummaryText());
      onNotify(isTH ? 'คัดลอกบทสรุปผู้บริหารลงคลิปบอร์ดแล้ว!' : 'Executive summary copied to clipboard!');
    } catch {
      onNotify(isTH ? 'ไม่สามารถคัดลอกข้อความได้' : 'Failed to copy summary', 'error');
    }
  };

  const handleDownloadWord = () => {
    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>รายงานวิจัยสถาบัน - ${scopeTitle}</title>
        <style>
          body { font-family: 'Sarabun', 'TH SarabunPSK', sans-serif; font-size: 14pt; line-height: 1.5; color: #1e293b; }
          h1 { font-size: 18pt; color: #003399; margin-bottom: 4pt; }
          h2 { font-size: 15pt; color: #003399; border-bottom: 1.5pt solid #cbd5e1; padding-bottom: 3pt; margin-top: 16pt; }
          h3 { font-size: 13pt; color: #0f172a; margin-top: 10pt; }
          p { margin: 6pt 0; }
          table { width: 100%; border-collapse: collapse; margin: 10pt 0; font-size: 12pt; }
          th, td { border: 1pt solid #cbd5e1; padding: 6pt 8pt; text-align: left; }
          th { background-color: #f1f5f9; color: #0f172a; font-weight: bold; }
          .center { text-align: center; }
          .meta { background: #f8fafc; border: 1pt solid #e2e8f0; padding: 10pt; margin-bottom: 14pt; font-size: 12pt; }
          ul { margin: 4pt 0 10pt 18pt; }
          li { margin-bottom: 4pt; }
        </style>
      </head>
      <body>
        <h1>รายงานวิจัยสถาบัน (Executive Summary Report)</h1>
        <p><strong>เรื่อง:</strong> การสำรวจความพึงพอใจของอาจารย์ผู้รับผิดชอบหลักสูตร อาจารย์ประจำหลักสูตร และอาจารย์ผู้สอนต่อการดำเนินงานหลักสูตรและกระบวนการเรียนการสอน มหาวิทยาลัยกรุงเทพ</p>
        <div class="meta">
          <strong>ขอบเขตการรายงาน:</strong> ${scopeTitle} &nbsp;|&nbsp;
          <strong>ระดับการศึกษา:</strong> ${levelTitle} &nbsp;|&nbsp;
          <strong>ปีการศึกษา:</strong> ${academicYear || '2568'}<br/>
          <strong>จำนวนกลุ่มตัวอย่าง (n):</strong> ${analytics.n} คน &nbsp;|&nbsp;
          <strong>วันที่ออกรายงาน:</strong> ${reportDateLabel}
        </div>

        <h2>1. บทสรุปผู้บริหาร (Executive Summary)</h2>
        <p>การสำรวจความคิดเห็นในขอบเขต <strong>${scopeTitle}</strong> (${levelTitle}) ประจำปีการศึกษา ${academicYear || '2568'} มีอาจารย์ร่วมตอบแบบสำรวจทั้งสิ้น <strong>${analytics.n} คน</strong> ประกอบด้วย อาจารย์ผู้รับผิดชอบหลักสูตร ${analytics.roles.Leader} คน, อาจารย์ประจำหลักสูตร ${analytics.roles.Regular} คน และอาจารย์ผู้สอน ${analytics.roles.Teacher} คน</p>
        <p>ผลการวิเคราะห์ความพึงพอใจภาพรวมทั้ง 5 ด้าน พบว่ามีค่าเฉลี่ยรวมเท่ากับ <strong>${analytics.overallMean.toFixed(2)}</strong> (S.D. = ${analytics.overallSD.toFixed(2)}) อยู่ในระดับ <strong>"${overallInterp.label}"</strong>${analytics.q6.total > 0 ? ` และจากการประเมินความพึงพอใจโดยรวม (ข้อ 6) พบว่าผู้ตอบแบบสำรวจมีความพึงพอใจร้อยละ <strong>${analytics.q6.satisfiedPct}%</strong> (${analytics.q6.satisfied} คน) และไม่มีความพึงพอใจร้อยละ <strong>${analytics.q6.dissatisfiedPct}%</strong> (${analytics.q6.dissatisfied} คน)` : ''}.</p>
        ${analytics.highestSection && analytics.lowestSection ? `<p>เมื่อพิจารณาจำแนกรายด้าน พบว่าด้านที่มีคะแนนเฉลี่ยสูงสุดคือ <strong>ด้านที่ ${analytics.highestSection.id} ${analytics.highestSection.titleTH}</strong> (ค่าเฉลี่ย ${analytics.highestSection.mean.toFixed(2)}) และด้านที่มีคะแนนเฉลี่ยต่ำสุดซึ่งควรได้รับการพัฒนาต่อเนื่องคือ <strong>ด้านที่ ${analytics.lowestSection.id} ${analytics.lowestSection.titleTH}</strong> (ค่าเฉลี่ย ${analytics.lowestSection.mean.toFixed(2)})</p>` : ''}

        <h2>2. ผลการประเมินความพึงพอใจรายด้าน (5 ด้าน)</h2>
        <table>
          <thead>
            <tr>
              <th class="center">ด้านที่</th>
              <th>องค์ประกอบการประเมิน</th>
              <th class="center">ค่าเฉลี่ย (X̄)</th>
              <th class="center">S.D.</th>
              <th class="center">ระดับคุณภาพ</th>
              <th class="center">อันดับ</th>
            </tr>
          </thead>
          <tbody>
            ${analytics.sectionStats.map(s => `
              <tr>
                <td class="center">${s.id}</td>
                <td>${s.titleTH}</td>
                <td class="center">${s.mean > 0 ? s.mean.toFixed(2) : '-'}</td>
                <td class="center">${s.sd > 0 ? s.sd.toFixed(2) : '-'}</td>
                <td class="center">${getScoreInterpretation(s.mean, true).label}</td>
                <td class="center">${s.rank ?? '-'}</td>
              </tr>
            `).join('')}
            <tr style="background:#eff6ff; font-weight:bold;">
              <td colspan="2">ภาพรวมเฉลี่ยทั้ง 5 ด้าน</td>
              <td class="center">${analytics.overallMean.toFixed(2)}</td>
              <td class="center">${analytics.overallSD.toFixed(2)}</td>
              <td class="center">${overallInterp.label}</td>
              <td class="center">-</td>
            </tr>
          </tbody>
        </table>

        <h2>3. ผลประเมินความพึงพอใจโดยรวม (ข้อคำถามที่ 6)</h2>
        <table>
          <thead>
            <tr>
              <th>ตัวเลือก</th>
              <th class="center">จำนวน (คน)</th>
              <th class="center">ร้อยละ</th>
              <th class="center">5 (มากที่สุด)</th>
              <th class="center">4 (มาก)</th>
              <th class="center">3 (ปานกลาง)</th>
              <th class="center">2 (น้อย)</th>
              <th class="center">1 (น้อยที่สุด)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1. มีความพึงพอใจ</td>
              <td class="center">${analytics.q6.satisfied}</td>
              <td class="center">${analytics.q6.satisfiedPct}%</td>
              ${[5,4,3,2,1].map(lv => `<td class="center">${analytics.q6.satisfiedLevels[lv] || 0}</td>`).join('')}
            </tr>
            <tr>
              <td>2. ไม่มีความพึงพอใจ</td>
              <td class="center">${analytics.q6.dissatisfied}</td>
              <td class="center">${analytics.q6.dissatisfiedPct}%</td>
              ${[5,4,3,2,1].map(lv => `<td class="center">${analytics.q6.dissatisfiedLevels[lv] || 0}</td>`).join('')}
            </tr>
          </tbody>
        </table>

        <h2>4. สรุปข้อคิดเห็นและข้อเสนอแนะเชิงคุณภาพ</h2>
        <h3>4.1 จุดเด่นในการดำเนินงาน (${analytics.qualitative.strengths.length} รายการ)</h3>
        ${analytics.qualitative.strengths.length > 0
          ? `<ul>${analytics.qualitative.strengths.map(item => `<li>${item.text} <span style="color:#64748b; font-size:10pt;">(${item.meta})</span></li>`).join('')}</ul>`
          : '<p>- ไม่มีข้อคิดเห็นเพิ่มเติม -</p>'}
        <h3>4.2 ประเด็นที่ควรพัฒนาและปรับปรุง (${analytics.qualitative.improvements.length} รายการ)</h3>
        ${analytics.qualitative.improvements.length > 0
          ? `<ul>${analytics.qualitative.improvements.map(item => `<li>${item.text} <span style="color:#64748b; font-size:10pt;">(${item.meta})</span></li>`).join('')}</ul>`
          : '<p>- ไม่มีข้อคิดเห็นเพิ่มเติม -</p>'}
        <h3>4.3 ข้อเสนอแนะเพิ่มเติม (${analytics.qualitative.comments.length} รายการ)</h3>
        ${analytics.qualitative.comments.length > 0
          ? `<ul>${analytics.qualitative.comments.map(item => `<li>${item.text} <span style="color:#64748b; font-size:10pt;">(${item.meta})</span></li>`).join('')}</ul>`
          : '<p>- ไม่มีข้อคิดเห็นเพิ่มเติม -</p>'}

        <h2>5. ข้อเสนอแนะเชิงนโยบายและแนวทางการพัฒนาสำหรับคณะวิชา</h2>
        <ul>
          ${analytics.prioritySections.map(sec => `<li><strong>ด้านที่ ${sec.id} (${sec.titleTH} - X̄ = ${sec.mean.toFixed(2)}):</strong> ${SECTION_RECOMMENDATIONS[sec.id]?.th || ''}</li>`).join('')}
        </ul>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `institutional_report_${selectedFaculty}_${Date.now()}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(isTH ? 'ส่งออกไฟล์รายงานวิจัยสถาบัน (.doc) สำเร็จ!' : 'Institutional report (.doc) downloaded!');
  };

  return (
    <div className="space-y-6">
      {/* REPORT CONTROL BAR (Hidden on Print) */}
      <div className="print:hidden bg-white rounded-2xl p-5 sm:p-6 border border-blue-100 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#003399] text-white rounded-xl shadow-xs shrink-0">
              <BookOpen size={20} className="text-amber-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-800">
                {isTH
                  ? 'ระบบออกรายงานวิจัยสถาบัน (Institutional Research Report)'
                  : 'Institutional Research Executive Summary Generator'}
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {isTH
                  ? 'เลือกขอบเขตคณะวิชาหรือภาพรวมมหาวิทยาลัย เพื่อสังเคราะห์รายงานสรุปเนื้อหาสำหรับนำเสนอคณบดีและผู้เกี่ยวข้อง'
                  : 'Select university-wide or faculty-specific scope to generate a presentation-ready summary brief for Deans and stakeholders.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live vs Sample Preview Mode Switcher */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setPreviewMode('live')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  !isShowingSample ? 'bg-white text-[#003399] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database size={13} />
                <span>{isTH ? `ข้อมูลจริง (${responses.length})` : `Live Data (${responses.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('sample')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isShowingSample ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye size={13} />
                <span>{isTH ? 'ตัวอย่างรายงาน' : 'Sample Preview'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopySummary}
              disabled={analytics.n === 0}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Copy size={14} />
              <span>{isTH ? 'คัดลอกบทสรุป' : 'Copy Brief'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadWord}
              disabled={analytics.n === 0}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <FileText size={14} />
              <span>{isTH ? 'ส่งออกไฟล์ Word (.doc)' : 'Export Word (.doc)'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={analytics.n === 0}
              className="px-4 py-2 bg-[#003399] hover:bg-blue-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Printer size={14} />
              <span>{isTH ? 'พิมพ์รายงาน / PDF' : 'Print / Save PDF'}</span>
            </button>
          </div>
        </div>

        {/* Sample Preview Notice Banner */}
        {isShowingSample && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-900 font-semibold">
              <Eye size={16} className="text-amber-600 shrink-0" />
              <span>
                {isTH
                  ? 'กำลังแสดง "ตัวอย่างรายงานวิจัยสถาบัน (Sample Preview)" ด้วยข้อมูลจำลองเพื่อให้ตรวจสอบรูปแบบรายงานก่อนใช้งานจริง'
                  : 'Showing "Sample Preview Mode" with illustrative data so you can inspect the institutional report layout.'}
              </span>
            </div>
            {responses.length > 0 && (
              <button
                type="button"
                onClick={() => setPreviewMode('live')}
                className="self-start sm:self-center px-3 py-1 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold shrink-0 cursor-pointer"
              >
                {isTH ? 'สลับกลับไปใช้ข้อมูลจริง' : 'Switch to Live Data'}
              </button>
            )}
          </div>
        )}

        {/* Scope Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Building2 size={13} className="text-[#003399]" />
              <span>{isTH ? 'ขอบเขตคณะวิชา / หน่วยงาน' : 'Faculty / School Scope'}</span>
            </label>
            <select
              value={selectedFaculty}
              onChange={(e) => setSelectedFaculty(e.target.value)}
              className="w-full text-xs sm:text-sm font-semibold bg-slate-50 text-slate-800 p-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#003399] outline-none cursor-pointer"
            >
              <option value="all">
                {isTH
                  ? `ภาพรวมทุกคณะวิชา (ทั้งหมด ${activeDataset.length} ฉบับ)`
                  : `All Faculties / University-Wide (${activeDataset.length} responses)`}
              </option>
              {facultyOptions.map(f => (
                <option key={f.id} value={f.id}>
                  {isTH ? `${f.nameTH} (${f.count} ฉบับ)` : `${f.nameEN} (${f.count})`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Award size={13} className="text-amber-500" />
              <span>{isTH ? 'ระดับการศึกษา' : 'Degree Level'}</span>
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full text-xs sm:text-sm font-semibold bg-slate-50 text-slate-800 p-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#003399] outline-none cursor-pointer"
            >
              <option value="all">{isTH ? 'ทุกระดับการศึกษา' : 'All Degree Levels'}</option>
              <option value="Bachelor">{isTH ? 'ระดับปริญญาตรี' : 'Bachelor Degree'}</option>
              <option value="Master">{isTH ? 'ระดับปริญญาโท' : 'Master Degree'}</option>
              <option value="Doctorate">{isTH ? 'ระดับปริญญาเอก' : 'Doctorate Degree'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* PRINTABLE INSTITUTIONAL RESEARCH BRIEF */}
      <div
        id="institutional-report-doc"
        className="bg-white rounded-3xl border border-slate-200/90 shadow-md p-6 sm:p-10 space-y-8 print:shadow-none print:border-0 print:p-0 print:rounded-none"
      >
        {/* DOCUMENT LETTERHEAD */}
        <div className="border-b-2 border-[#003399] pb-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 bg-[#003399] rounded-xl flex items-center justify-center text-white font-black text-xl shrink-0">
                BU
              </div>
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-600 block">
                  {isTH ? 'รายงานวิจัยสถาบัน • สำนักประกันคุณภาพการศึกษา มหาวิทยาลัยกรุงเทพ' : 'Institutional Research Brief • Bangkok University Quality Assurance'}
                </span>
                <h2 className="text-lg sm:text-2xl font-black text-[#003399] leading-snug">
                  {isTH
                    ? 'รายงานสรุปผลการสำรวจความพึงพอใจของคณาจารย์ต่อการดำเนินงานหลักสูตรและกระบวนการเรียนการสอน'
                    : 'Executive Summary Report: Faculty Satisfaction on Curriculum Operations & Teaching-Learning Process'}
                </h2>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-xs">
            <div>
              <span className="text-slate-400 font-bold block text-[10px] uppercase">
                {isTH ? 'ขอบเขตการนำเสนอ' : 'Report Scope'}
              </span>
              <span className="font-bold text-slate-800">{scopeTitle}</span>
            </div>
            <div>
              <span className="text-slate-400 font-bold block text-[10px] uppercase">
                {isTH ? 'ปีการศึกษา / ระดับ' : 'Academic Year / Level'}
              </span>
              <span className="font-bold text-slate-800">
                {academicYear || '2568'} • {levelTitle}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-bold block text-[10px] uppercase">
                {isTH ? 'ขนาดกลุ่มตัวอย่าง (n)' : 'Sample Size (n)'}
              </span>
              <span className="font-black text-[#003399] text-sm tabular-nums">
                {analytics.n} {isTH ? 'คน' : 'respondents'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-bold block text-[10px] uppercase">
                {isTH ? 'วันที่ออกรายงาน' : 'Generated Date'}
              </span>
              <span className="font-bold text-slate-800">{reportDateLabel}</span>
            </div>
          </div>
        </div>

        {/* EMPTY DATA GUARD */}
        {analytics.n === 0 ? (
          <div className="py-16 text-center space-y-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200 px-4">
            <AlertTriangle size={32} className="text-amber-500 mx-auto" />
            <div className="space-y-1">
              <h4 className="text-base font-bold text-slate-700">
                {isTH ? 'ยังไม่มีข้อมูลแบบสำรวจจริงในขอบเขตที่เลือก' : 'No Live Survey Responses Found for Selected Scope'}
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {isTH
                  ? 'กรุณาเปลี่ยนตัวกรองคณะวิชาหรือระดับการศึกษาด้านบน หรือกดปุ่มด้านล่างเพื่อดูตัวอย่างรูปแบบรายงานวิจัยสถาบัน'
                  : 'Please adjust the Faculty or Degree Level filter above, or click below to preview a sample institutional research report.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewMode('sample')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#003399] hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              <Eye size={14} />
              <span>{isTH ? 'แสดงตัวอย่างรายงานวิจัยสถาบัน' : 'View Sample Institutional Report'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* SECTION 1: EXECUTIVE SUMMARY NARRATIVE */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <span className="h-7 w-7 rounded-lg bg-[#003399] text-white flex items-center justify-center font-black text-xs">1</span>
                <h3 className="text-base sm:text-lg font-black text-slate-900">
                  {isTH ? 'บทสรุปผู้บริหาร (Executive Summary)' : '1. Executive Summary'}
                </h3>
              </div>

              <div className="bg-blue-50/40 border border-blue-100 rounded-2xl p-5 space-y-3 text-sm sm:text-[15px] text-slate-800 leading-relaxed">
                {isTH ? (
                  <>
                    <p>
                      การวิจัยสถาบันฉบับนี้สรุปผลการสำรวจความคิดเห็นของคณาจารย์ในขอบเขต <strong>{scopeTitle}</strong> ({levelTitle})
                      ประจำปีการศึกษา <strong>{academicYear || '2568'}</strong> โดยมีผู้ตอบแบบสำรวจรวมทั้งสิ้น <strong>{analytics.n} คน</strong>
                      จำแนกเป็นอาจารย์ผู้รับผิดชอบหลักสูตร <strong>{analytics.roles.Leader} คน</strong>
                      ({analytics.n > 0 ? ((analytics.roles.Leader / analytics.n) * 100).toFixed(1) : '0'}%),
                      อาจารย์ประจำหลักสูตร <strong>{analytics.roles.Regular} คน</strong>
                      ({analytics.n > 0 ? ((analytics.roles.Regular / analytics.n) * 100).toFixed(1) : '0'}%)
                      และอาจารย์ผู้สอน <strong>{analytics.roles.Teacher} คน</strong>
                      ({analytics.n > 0 ? ((analytics.roles.Teacher / analytics.n) * 100).toFixed(1) : '0'}%)
                      ครอบคลุมทั้งหมด <strong>{analytics.unitBreakdown.length}</strong> {selectedFaculty === 'all' ? 'คณะวิชา' : 'หลักสูตร'}
                    </p>
                    <p>
                      ผลการประเมินความพึงพอใจต่อการดำเนินงานหลักสูตรและกระบวนการเรียนการสอนทั้ง 5 ด้านในภาพรวม
                      มีค่าเฉลี่ยเท่ากับ <strong>{analytics.overallMean.toFixed(2)}</strong> (S.D. = {analytics.overallSD.toFixed(2)})
                      ซึ่งอยู่ในระดับคุณภาพ <strong>"{overallInterp.label}"</strong>
                      {analytics.q6.total > 0 && (
                        <>
                          {' '}และจากการประเมินความพึงพอใจโดยรวมของอาจารย์ (ข้อคำถามที่ 6) พบว่าผู้ตอบแบบสำรวจ
                          <strong className="text-emerald-700"> มีความพึงพอใจร้อยละ {analytics.q6.satisfiedPct}% ({analytics.q6.satisfied} คน)</strong>
                          {' '}และ<strong className="text-rose-700">ไม่มีความพึงพอใจร้อยละ {analytics.q6.dissatisfiedPct}% ({analytics.q6.dissatisfied} คน)</strong>
                        </>
                      )}
                    </p>
                    {analytics.highestSection && analytics.lowestSection && (
                      <p>
                        เมื่อพิจารณารายด้าน พบว่าจุดแข็งสำคัญอยู่ที่ <strong>ด้านที่ {analytics.highestSection.id}: {analytics.highestSection.titleTH}</strong>
                        {' '}(ค่าเฉลี่ยสูงสุด <strong>{analytics.highestSection.mean.toFixed(2)}</strong> ระดับ{getScoreInterpretation(analytics.highestSection.mean, true).label})
                        ในขณะที่ประเด็นที่มีโอกาสในการพัฒนาเพิ่มเติมคือ <strong>ด้านที่ {analytics.lowestSection.id}: {analytics.lowestSection.titleTH}</strong>
                        {' '}(ค่าเฉลี่ย <strong>{analytics.lowestSection.mean.toFixed(2)}</strong> ระดับ{getScoreInterpretation(analytics.lowestSection.mean, true).label})
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p>
                      This institutional research brief synthesizes faculty feedback within <strong>{scopeTitle}</strong> ({levelTitle})
                      for Academic Year <strong>{academicYear || '2568'}</strong>, encompassing <strong>n = {analytics.n}</strong> respondents:
                      {' '}<strong>{analytics.roles.Leader}</strong> Program Directors, <strong>{analytics.roles.Regular}</strong> Curriculum Faculty,
                      and <strong>{analytics.roles.Teacher}</strong> Instructors across <strong>{analytics.unitBreakdown.length}</strong> {selectedFaculty === 'all' ? 'faculties' : 'programs'}.
                    </p>
                    <p>
                      Across all five quality assurance dimensions, the overall composite mean is <strong>{analytics.overallMean.toFixed(2)}</strong>
                      {' '}(S.D. = {analytics.overallSD.toFixed(2)}), interpreted as <strong>"{overallInterp.label}"</strong>.
                      {analytics.q6.total > 0 && (
                        <>
                          {' '}On overall satisfaction (Question 6), <strong>{analytics.q6.satisfiedPct}% ({analytics.q6.satisfied})</strong> reported being Satisfied,
                          while <strong>{analytics.q6.dissatisfiedPct}% ({analytics.q6.dissatisfied})</strong> reported being Dissatisfied.
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>

              {/* 4 Executive KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">{isTH ? 'กลุ่มตัวอย่าง' : 'Respondents'}</span>
                  <div className="text-2xl font-black text-[#003399] mt-1 tabular-nums">{analytics.n}</div>
                  <span className="text-[11px] text-slate-500 font-medium">{analytics.unitBreakdown.length} {selectedFaculty === 'all' ? (isTH ? 'คณะวิชา' : 'Faculties') : (isTH ? 'หลักสูตร' : 'Programs')}</span>
                </div>
                <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">{isTH ? 'ค่าเฉลี่ยรวม 5 ด้าน' : 'Overall Mean'}</span>
                  <div className="text-2xl font-black text-amber-600 mt-1 tabular-nums">{analytics.overallMean.toFixed(2)}</div>
                  <span className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded border ${overallInterp.color}`}>
                    {overallInterp.label}
                  </span>
                </div>
                <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40">
                  <span className="text-[11px] font-bold text-emerald-700 uppercase">{isTH ? 'มีความพึงพอใจ (ข้อ 6)' : 'Satisfied (Q6)'}</span>
                  <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">{analytics.q6.satisfiedPct}%</div>
                  <span className="text-[11px] text-emerald-800 font-medium">{analytics.q6.satisfied} {isTH ? 'จาก' : 'of'} {analytics.q6.total} {isTH ? 'คน' : 'resp.'}</span>
                </div>
                <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">{isTH ? 'ข้อเสนอแนะเชิงคุณภาพ' : 'Qualitative Inputs'}</span>
                  <div className="text-2xl font-black text-indigo-700 mt-1 tabular-nums">
                    {analytics.qualitative.strengths.length + analytics.qualitative.improvements.length + analytics.qualitative.comments.length}
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">{isTH ? 'รายการความคิดเห็น' : 'Written comments'}</span>
                </div>
              </div>
            </section>

            {/* SECTION 2: RESPONDENT DEMOGRAPHICS */}
            <section className="space-y-4 break-inside-avoid">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <span className="h-7 w-7 rounded-lg bg-[#003399] text-white flex items-center justify-center font-black text-xs">2</span>
                <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <Users size={18} className="text-[#003399]" />
                  <span>{isTH ? 'ข้อมูลพื้นฐานกลุ่มตัวอย่างและการกระจายตัว' : '2. Respondent Profile & Unit Coverage'}</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Role table */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 border-b text-xs font-bold text-slate-700">
                    {isTH ? 'จำแนกตามบทบาทหน้าที่ของอาจารย์' : 'Breakdown by Faculty Role'}
                  </div>
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b text-slate-400 text-[11px]">
                        <th className="p-3">{isTH ? 'ประเภทผู้ตอบ' : 'Role'}</th>
                        <th className="p-3 text-center">{isTH ? 'จำนวน (คน)' : 'Count'}</th>
                        <th className="p-3 text-right">{isTH ? 'ร้อยละ' : '%'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-medium text-slate-700">
                      {[
                        { label: isTH ? 'อาจารย์ผู้รับผิดชอบหลักสูตร' : 'Program Director', count: analytics.roles.Leader },
                        { label: isTH ? 'อาจารย์ประจำหลักสูตร' : 'Curriculum Faculty', count: analytics.roles.Regular },
                        { label: isTH ? 'อาจารย์ผู้สอน' : 'Instructor', count: analytics.roles.Teacher }
                      ].map(row => (
                        <tr key={row.label}>
                          <td className="p-3 font-semibold">{row.label}</td>
                          <td className="p-3 text-center tabular-nums font-bold">{row.count}</td>
                          <td className="p-3 text-right tabular-nums">
                            {analytics.n > 0 ? ((row.count / analytics.n) * 100).toFixed(1) : '0.0'}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Faculty or Program breakdown table */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 border-b text-xs font-bold text-slate-700">
                    {selectedFaculty === 'all'
                      ? (isTH ? 'จำแนกตามคณะวิชาที่ร่วมตอบแบบสำรวจ' : 'Breakdown by Participating Faculty')
                      : (isTH ? 'จำแนกตามหลักสูตรภายในคณะ' : 'Breakdown by Program in Faculty')}
                  </div>
                  <div className="max-h-60 overflow-y-auto print:max-h-none">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b text-slate-400 text-[11px]">
                          <th className="p-3">{selectedFaculty === 'all' ? (isTH ? 'คณะวิชา' : 'Faculty') : (isTH ? 'หลักสูตร' : 'Program')}</th>
                          <th className="p-3 text-center">{isTH ? 'จำนวน' : 'n'}</th>
                          <th className="p-3 text-right">{isTH ? 'X̄ รวม' : 'Mean'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-medium text-slate-700">
                        {analytics.unitBreakdown.map(u => (
                          <tr key={u.name}>
                            <td className="p-3 font-semibold">{u.name}</td>
                            <td className="p-3 text-center tabular-nums">{u.count} ({u.pct}%)</td>
                            <td className="p-3 text-right tabular-nums font-bold text-[#003399]">
                              {u.mean > 0 ? u.mean.toFixed(2) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 3: QUANTITATIVE DIMENSION & Q6 ANALYSIS */}
            <section className="space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <span className="h-7 w-7 rounded-lg bg-[#003399] text-white flex items-center justify-center font-black text-xs">3</span>
                <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <TrendingUp size={18} className="text-[#003399]" />
                  <span>{isTH ? 'ผลการวิเคราะห์ความพึงพอใจรายด้าน (5 ด้าน) และภาพรวมข้อ 6' : '3. Quantitative Results by Dimension & Overall Satisfaction'}</span>
                </h3>
              </div>

              {/* 5 Dimensions Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b text-slate-700 font-bold text-[11px] uppercase">
                      <th className="p-3 text-center">{isTH ? 'ด้านที่' : 'Dim.'}</th>
                      <th className="p-3">{isTH ? 'องค์ประกอบการประเมิน' : 'Dimension'}</th>
                      <th className="p-3 text-center">{isTH ? 'ค่าเฉลี่ย (X̄)' : 'Mean'}</th>
                      <th className="p-3 text-center">S.D.</th>
                      <th className="p-3 min-w-[140px]">{isTH ? 'กราฟเปรียบเทียบ' : 'Visual Score'}</th>
                      <th className="p-3 text-center">{isTH ? 'แปลผลคุณภาพ' : 'Level'}</th>
                      <th className="p-3 text-center">{isTH ? 'อันดับ' : 'Rank'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-slate-700 font-medium">
                    {analytics.sectionStats.map(sec => {
                      const interp = getScoreInterpretation(sec.mean, isTH);
                      const barPct = Math.min(100, Math.max(0, (sec.mean / 5) * 100));
                      return (
                        <tr key={sec.id}>
                          <td className="p-3 text-center font-black text-[#003399]">{sec.id}</td>
                          <td className="p-3">
                            <div className="font-bold text-slate-800">{isTH ? sec.titleTH : sec.titleEN}</div>
                            {isTH && <div className="text-[11px] text-slate-400 italic">{sec.titleEN}</div>}
                          </td>
                          <td className="p-3 text-center font-black text-[#003399] tabular-nums">{sec.mean > 0 ? sec.mean.toFixed(2) : '-'}</td>
                          <td className="p-3 text-center tabular-nums text-slate-500">{sec.sd > 0 ? sec.sd.toFixed(2) : '-'}</td>
                          <td className="p-3">
                            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                              <div
                                className="h-full bg-[#003399] rounded-full"
                                style={{ width: `${barPct}%` }}
                              ></div>
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${interp.color}`}>
                              {interp.label}
                            </span>
                          </td>
                          <td className="p-3 text-center font-bold tabular-nums">
                            {sec.rank ? `#${sec.rank}` : '-'}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-blue-50/70 font-black text-[#003399] border-t-2 border-blue-200">
                      <td className="p-3 text-center" colSpan={2}>
                        {isTH ? 'ภาพรวมเฉลี่ยทั้ง 5 ด้าน' : 'Overall Composite Average (5 Dimensions)'}
                      </td>
                      <td className="p-3 text-center tabular-nums">{analytics.overallMean.toFixed(2)}</td>
                      <td className="p-3 text-center tabular-nums">{analytics.overallSD.toFixed(2)}</td>
                      <td className="p-3">
                        <div className="w-full bg-blue-100 rounded-full h-2.5 overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full"
                            style={{ width: `${(analytics.overallMean / 5) * 100}%` }}
                          ></div>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${overallInterp.color}`}>
                          {overallInterp.label}
                        </span>
                      </td>
                      <td className="p-3 text-center">-</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Question 6 Summary */}
              <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50/40 space-y-3 break-inside-avoid">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-black text-slate-800">
                    {isTH
                      ? 'ผลประเมินข้อคำถามที่ 6: ความพึงพอใจต่อการบริหารจัดการหลักสูตรและกระบวนการเรียนการสอนโดยรวม'
                      : 'Question 6: Overall Satisfaction with Curriculum Management & Teaching-Learning Process'}
                  </h4>
                  <span className="text-xs font-bold text-slate-500">
                    n = {analytics.q6.total}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse bg-white rounded-xl overflow-hidden border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 border-b font-bold text-slate-600">
                        <th className="p-2.5">{isTH ? 'ทางเลือกหลัก' : 'Choice'}</th>
                        <th className="p-2.5 text-center">{isTH ? 'จำนวน' : 'Count'}</th>
                        <th className="p-2.5 text-center">{isTH ? 'ร้อยละ' : '%'}</th>
                        <th className="p-2.5 text-center">5</th>
                        <th className="p-2.5 text-center">4</th>
                        <th className="p-2.5 text-center">3</th>
                        <th className="p-2.5 text-center">2</th>
                        <th className="p-2.5 text-center">1</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-medium">
                      <tr>
                        <td className="p-2.5 font-bold text-emerald-700">{isTH ? '1. มีความพึงพอใจ' : '1. Satisfied'}</td>
                        <td className="p-2.5 text-center font-bold tabular-nums">{analytics.q6.satisfied}</td>
                        <td className="p-2.5 text-center font-bold tabular-nums">{analytics.q6.satisfiedPct}%</td>
                        {[5, 4, 3, 2, 1].map(lv => (
                          <td key={lv} className="p-2.5 text-center tabular-nums">{analytics.q6.satisfiedLevels[lv] || 0}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="p-2.5 font-bold text-rose-700">{isTH ? '2. ไม่มีความพึงพอใจ' : '2. Dissatisfied'}</td>
                        <td className="p-2.5 text-center font-bold tabular-nums">{analytics.q6.dissatisfied}</td>
                        <td className="p-2.5 text-center font-bold tabular-nums">{analytics.q6.dissatisfiedPct}%</td>
                        {[5, 4, 3, 2, 1].map(lv => (
                          <td key={lv} className="p-2.5 text-center tabular-nums">{analytics.q6.dissatisfiedLevels[lv] || 0}</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Top 3 Strengths vs Top 3 Improvement Items */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 break-inside-avoid">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <h4 className="text-xs sm:text-sm font-black text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle size={16} className="text-emerald-600" />
                    <span>{isTH ? 'ประเด็นจุดแข็งสูงสุด (Top 3 Strengths)' : 'Top 3 Highest-Rated Indicators'}</span>
                  </h4>
                  <ul className="space-y-2">
                    {analytics.topStrengths.map((q, idx) => (
                      <li key={q.id} className="bg-white rounded-xl p-3 border border-emerald-100 flex items-start justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <span className="font-bold text-emerald-700">#{idx + 1} ({q.section}.{q.order})</span>
                          <p className="text-slate-800 font-semibold leading-snug">{isTH ? q.textTH : q.textEN}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black tabular-nums shrink-0">
                          {q.mean.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                  <h4 className="text-xs sm:text-sm font-black text-amber-900 flex items-center gap-1.5">
                    <Target size={16} className="text-amber-600" />
                    <span>{isTH ? 'ประเด็นควรพัฒนาเร่งด่วน (Top 3 Priorities)' : 'Top 3 Improvement Priorities'}</span>
                  </h4>
                  <ul className="space-y-2">
                    {analytics.topImprovements.map((q, idx) => (
                      <li key={q.id} className="bg-white rounded-xl p-3 border border-amber-100 flex items-start justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <span className="font-bold text-amber-700">#{idx + 1} ({q.section}.{q.order})</span>
                          <p className="text-slate-800 font-semibold leading-snug">{isTH ? q.textTH : q.textEN}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-black tabular-nums shrink-0">
                          {q.mean.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            {/* SECTION 4: QUALITATIVE FEEDBACK SYNTHESIS */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <span className="h-7 w-7 rounded-lg bg-[#003399] text-white flex items-center justify-center font-black text-xs">4</span>
                <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <MessageSquareQuote size={18} className="text-[#003399]" />
                  <span>{isTH ? 'สรุปข้อคิดเห็นและข้อเสนอแนะเชิงคุณภาพ (Qualitative Feedback)' : '4. Qualitative Feedback Synthesis'}</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {[
                  {
                    title: isTH ? `4.1 จุดเด่น / ข้อดีในการดำเนินงานของหลักสูตร (${analytics.qualitative.strengths.length})` : `4.1 Strengths (${analytics.qualitative.strengths.length})`,
                    items: analytics.qualitative.strengths,
                    boxClass: 'border-emerald-200 bg-emerald-50/30',
                    dotClass: 'bg-emerald-500'
                  },
                  {
                    title: isTH ? `4.2 ข้อที่ควรพัฒนา / สิ่งที่ควรปรับปรุง (${analytics.qualitative.improvements.length})` : `4.2 Areas for Improvement (${analytics.qualitative.improvements.length})`,
                    items: analytics.qualitative.improvements,
                    boxClass: 'border-orange-200 bg-orange-50/30',
                    dotClass: 'bg-orange-500'
                  },
                  {
                    title: isTH ? `4.3 ข้อเสนอแนะอื่นๆ (${analytics.qualitative.comments.length})` : `4.3 General Suggestions (${analytics.qualitative.comments.length})`,
                    items: analytics.qualitative.comments,
                    boxClass: 'border-blue-200 bg-blue-50/30',
                    dotClass: 'bg-blue-500'
                  }
                ].map(group => (
                  <div key={group.title} className={`rounded-2xl border p-4 sm:p-5 space-y-2.5 ${group.boxClass}`}>
                    <h4 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${group.dotClass}`}></span>
                      <span>{group.title}</span>
                    </h4>
                    {group.items.length === 0 ? (
                      <p className="text-xs text-slate-400 italic pl-4">
                        {isTH ? 'ไม่มีข้อคิดเห็นเพิ่มเติมในหมวดนี้' : 'No additional written feedback in this category.'}
                      </p>
                    ) : (
                      <ul className="space-y-2 pl-1">
                        {group.items.map((item, idx) => (
                          <li key={idx} className="bg-white/90 rounded-xl px-3.5 py-2.5 border border-slate-200/70 text-xs sm:text-sm text-slate-700 leading-relaxed">
                            <p className="font-medium text-slate-800">“{item.text}”</p>
                            <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">— {item.meta}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* SECTION 5: STRATEGIC RECOMMENDATIONS FOR FACULTY & STAKEHOLDERS */}
            <section className="space-y-4 break-inside-avoid">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <span className="h-7 w-7 rounded-lg bg-[#003399] text-white flex items-center justify-center font-black text-xs">5</span>
                <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                  <Compass size={18} className="text-[#003399]" />
                  <span>{isTH ? 'ข้อเสนอแนะเชิงนโยบายและแนวทางการพัฒนาสำหรับคณะวิชาและผู้เกี่ยวข้อง' : '5. Strategic Recommendations for Faculty & Stakeholders'}</span>
                </h3>
              </div>

              <div className="bg-gradient-to-br from-slate-50 to-blue-50/40 border border-blue-200/70 rounded-2xl p-5 space-y-3">
                {analytics.prioritySections.map((sec, idx) => (
                  <div key={sec.id} className="bg-white rounded-xl p-4 border border-slate-200/80 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-black text-[#003399]">
                        {isTH
                          ? `แนวทางที่ ${idx + 1}: ด้านที่ ${sec.id} — ${sec.titleTH}`
                          : `Action ${idx + 1}: Dimension ${sec.id} — ${sec.titleEN}`}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#003399] tabular-nums shrink-0">
                        X̄ = {sec.mean.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
                      {isTH ? SECTION_RECOMMENDATIONS[sec.id]?.th : SECTION_RECOMMENDATIONS[sec.id]?.en}
                    </p>
                  </div>
                ))}

                {analytics.q6.dissatisfied > 0 && (
                  <div className="bg-rose-50/60 rounded-xl p-4 border border-rose-200 space-y-1">
                    <span className="text-xs sm:text-sm font-black text-rose-800 block">
                      {isTH
                        ? `ประเด็นติดตามเร่งด่วนจากการประเมินข้อที่ 6 (พบผู้ตอบไม่พึงพอใจ ${analytics.q6.dissatisfied} คน / ${analytics.q6.dissatisfiedPct}%)`
                        : `Follow-up Required from Question 6 (${analytics.q6.dissatisfied} Dissatisfied / ${analytics.q6.dissatisfiedPct}%)`}
                    </span>
                    <p className="text-xs sm:text-sm text-rose-900 leading-relaxed font-medium">
                      {isTH
                        ? 'แนะนำให้ผู้บริหารคณะวิชาและประธานหลักสูตรนำข้อคิดเห็นเชิงคุณภาพในหมวด 4.2 และประเด็นที่มีคะแนนเฉลี่ยต่ำสุดในหมวด 3 มาทบทวนในวาระการประชุมคณะกรรมการบริหารหลักสูตร เพื่อจัดทำแผนแก้ไขปัญหาเชิงรุกและสื่อสารผลกลับไปยังคณาจารย์ผู้สอน'
                        : 'Faculty leadership and program directors should review the qualitative feedback in Section 4.2 alongside the lowest-scoring indicators in Section 3 during the next curriculum board meeting to establish targeted corrective actions.'}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
