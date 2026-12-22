import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';
import {
  Download,
  Printer,
  Search,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  FileSpreadsheet
} from 'lucide-react';
import {
  THREE_YEAR_PROGRAM_DATA,
  THREE_YEAR_SOURCE_CSV_URL,
  ThreeYearProgramRow
} from '../data/threeYearData';
import { SurveyResponse, Question, Language } from '../types';

interface ThreeYearComparisonReportProps {
  responses: SurveyResponse[];
  questions: Question[];
  currentLanguage: Language;
  onNotify: (text: string, type?: 'success' | 'error') => void;
}

type SortField =
  | 'program_name'
  | 'unit_name_th'
  | 'level_th'
  | 'AVG_2567'
  | 'AVG_2568'
  | 'AVG_2569'
  | 'diff_AVG'
  | 'diff_CUR'
  | 'diff_FAC';

interface LiveProgramMetrics {
  count: number;
  Y69_CUR: number | null;
  Y69_TL: number | null;
  Y69_SVC: number | null;
  Y69_STAFF: number | null;
  Y69_FAC: number | null;
  AVG_2569: number | null;
}

interface EnrichedProgramRow extends ThreeYearProgramRow {
  Y69_CUR: number | null;
  Y69_TL: number | null;
  Y69_SVC: number | null;
  Y69_STAFF: number | null;
  Y69_FAC: number | null;
  AVG_2569: number | null;
  n_2569: number;
  diff_2569_2568: number | null;
}

function normalizeName(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/หลักสูตรนานาชาติ/g, '')
    .replace(/หลักสูตรภาษาไทย/g, '')
    .replace(/หลักสูตรภาษาอังกฤษ/g, '')
    .replace(/สาขาวิชา/g, '')
    .replace(/หลักสูตร/g, '')
    .replace(/การ/g, '')
    .replace(/[^ก-๙a-z0-9]/g, '')
    .trim();
}

function mapLevelToThai(level: SurveyResponse['educationLevel']): string {
  if (level === 'Master') return 'ปริญญาโท';
  if (level === 'Doctorate') return 'ปริญญาเอก';
  return 'ปริญญาตรี';
}

function meanOf(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function fmt(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

function fmtDiff(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}`;
}

function diffTextClass(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'text-slate-400';
  if (val > 0.0001) return 'text-emerald-700 font-semibold';
  if (val < -0.0001) return 'text-rose-700 font-semibold';
  return 'text-slate-600';
}

function computeSectionMeans(resp: SurveyResponse, questions: Question[]) {
  const secScores: Record<number, number[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  questions.forEach((q) => {
    const score = resp.ratings?.[q.id];
    if (typeof score === 'number' && score >= 1 && score <= 5 && secScores[q.section]) {
      secScores[q.section].push(score);
    }
  });
  return {
    s1: meanOf(secScores[1]),
    s2: meanOf(secScores[2]),
    s3: meanOf(secScores[3]),
    s4: meanOf(secScores[4]),
    s5: meanOf(secScores[5])
  };
}

function shortUnitName(name: string): string {
  return name
    .replace(/^คณะ/, '')
    .replace('การสร้างเจ้าของธุรกิจและการบริหารกิจการ', 'สร้างเจ้าของธุรกิจฯ')
    .replace('มนุษยศาสตร์และการจัดการการท่องเที่ยว', 'มนุษยศาสตร์ฯ')
    .replace('เทคโนโลยีสารสนเทศและนวัตกรรม', 'IT และนวัตกรรม')
    .replace('ดิจิทัลมีเดียและศิลปะภาพยนตร์', 'ดิจิทัลมีเดียฯ')
    .replace('เศรษฐศาสตร์และการลงทุน', 'เศรษฐศาสตร์ฯ')
    .replace('วิทยาลัยนานาชาติจีน', 'นานาชาติจีน')
    .replace('วิทยาลัยนานาชาติ', 'นานาชาติ (BUI)');
}

function matchResponseToProgram(resp: SurveyResponse, rows: ThreeYearProgramRow[]): string[] {
  const respLevel = mapLevelToThai(resp.educationLevel);
  const respMajorNorm = normalizeName(resp.majorNameTH || '');
  const respProgNorm = normalizeName(resp.programNameTH || '');
  const respFac = (resp.facultyNameTH || '').trim();

  const candidates = rows.filter(
    (r) => r.unit_name_th === respFac && r.level_th === respLevel
  );

  const exactMatches = candidates.filter((r) => {
    const names = [r.program_name, r.name_2568, r.name_2567].filter(Boolean).map(normalizeName);
    return (respMajorNorm && names.includes(respMajorNorm)) || (respProgNorm && names.includes(respProgNorm));
  });

  if (exactMatches.length > 0) {
    return exactMatches.map((m) => m.program_id);
  }

  // Soft containment match inside same faculty & level
  const softMatches = candidates.filter((r) => {
    const names = [r.program_name, r.name_2568, r.name_2567].filter(Boolean).map(normalizeName);
    return names.some(
      (n) => n && respMajorNorm && (n.includes(respMajorNorm) || respMajorNorm.includes(n))
    );
  });

  if (softMatches.length > 0) {
    return softMatches.map((m) => m.program_id);
  }

  // Cross-unit fallback (e.g. MBA/Innovation moved between faculty & GRAD/BUI)
  const crossExact = rows.filter((r) => {
    if (r.level_th !== respLevel) return false;
    const names = [r.program_name, r.name_2568, r.name_2567].filter(Boolean).map(normalizeName);
    return respMajorNorm && names.includes(respMajorNorm);
  });

  return crossExact.map((m) => m.program_id);
}

export default function ThreeYearComparisonReport({
  responses,
  questions,
  currentLanguage,
  onNotify
}: ThreeYearComparisonReportProps) {
  const isTH = currentLanguage === 'TH';

  const [selectedUnit, setSelectedUnit] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [includeDuplicates, setIncludeDuplicates] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [liveScope, setLiveScope] = useState<'2569' | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('diff_AVG');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [expandedUnitCode, setExpandedUnitCode] = useState<string | null>(null);
  const [tableView, setTableView] = useState<'faculty' | 'programs'>('faculty');
  const [facultyDimMode, setFacultyDimMode] = useState<'compare' | 'y2568' | 'y2567' | 'y2569'>('y2568');

  // Filter live 2569 responses based on toggle
  const responses2569Only = useMemo(
    () => responses.filter((r) => String(r.academicYear || '').trim() === '2569'),
    [responses]
  );

  const activeLiveResponses = useMemo(
    () => (liveScope === '2569' ? responses2569Only : responses),
    [liveScope, responses2569Only, responses]
  );

  // Aggregate live responses by matched CSV program_id
  const liveByProgramId = useMemo(() => {
    const buckets: Record<
      string,
      { s1: number[]; s2: number[]; s3: number[]; s4: number[]; s5: number[]; count: number }
    > = {};

    activeLiveResponses.forEach((resp) => {
      const matchedIds = matchResponseToProgram(resp, THREE_YEAR_PROGRAM_DATA);
      if (matchedIds.length === 0) return;
      const sec = computeSectionMeans(resp, questions);
      matchedIds.forEach((pid) => {
        if (!buckets[pid]) {
          buckets[pid] = { s1: [], s2: [], s3: [], s4: [], s5: [], count: 0 };
        }
        buckets[pid].count += 1;
        if (sec.s1 !== null) buckets[pid].s1.push(sec.s1);
        if (sec.s2 !== null) buckets[pid].s2.push(sec.s2);
        if (sec.s3 !== null) buckets[pid].s3.push(sec.s3);
        if (sec.s4 !== null) buckets[pid].s4.push(sec.s4);
        if (sec.s5 !== null) buckets[pid].s5.push(sec.s5);
      });
    });

    const out: Record<string, LiveProgramMetrics> = {};
    Object.entries(buckets).forEach(([pid, b]) => {
      const Y69_CUR = meanOf(b.s1);
      const Y69_TL = meanOf(b.s2);
      const Y69_SVC = meanOf(b.s3);
      const Y69_STAFF = meanOf(b.s4);
      const Y69_FAC = meanOf(b.s5);
      const AVG_2569 = meanOf([Y69_CUR, Y69_TL, Y69_SVC, Y69_STAFF, Y69_FAC]);
      out[pid] = {
        count: b.count,
        Y69_CUR,
        Y69_TL,
        Y69_SVC,
        Y69_STAFF,
        Y69_FAC,
        AVG_2569
      };
    });
    return out;
  }, [activeLiveResponses, questions]);

  // Overall live 2569 university-wide averages (includes even unmatched responses)
  const overallLive2569 = useMemo(() => {
    if (activeLiveResponses.length === 0) {
      return {
        count: 0,
        matchedPrograms: 0,
        Y69_CUR: null as number | null,
        Y69_TL: null as number | null,
        Y69_SVC: null as number | null,
        Y69_STAFF: null as number | null,
        Y69_FAC: null as number | null,
        AVG_2569: null as number | null
      };
    }

    const s1: number[] = [];
    const s2: number[] = [];
    const s3: number[] = [];
    const s4: number[] = [];
    const s5: number[] = [];

    activeLiveResponses.forEach((resp) => {
      const sec = computeSectionMeans(resp, questions);
      if (sec.s1 !== null) s1.push(sec.s1);
      if (sec.s2 !== null) s2.push(sec.s2);
      if (sec.s3 !== null) s3.push(sec.s3);
      if (sec.s4 !== null) s4.push(sec.s4);
      if (sec.s5 !== null) s5.push(sec.s5);
    });

    const Y69_CUR = meanOf(s1);
    const Y69_TL = meanOf(s2);
    const Y69_SVC = meanOf(s3);
    const Y69_STAFF = meanOf(s4);
    const Y69_FAC = meanOf(s5);
    const matchedUnique = Object.keys(liveByProgramId).filter((pid) => {
      const row = THREE_YEAR_PROGRAM_DATA.find((r) => r.program_id === pid);
      return row?.count_once === 1;
    }).length;

    return {
      count: activeLiveResponses.length,
      matchedPrograms: matchedUnique,
      Y69_CUR,
      Y69_TL,
      Y69_SVC,
      Y69_STAFF,
      Y69_FAC,
      AVG_2569: meanOf([Y69_CUR, Y69_TL, Y69_SVC, Y69_STAFF, Y69_FAC])
    };
  }, [activeLiveResponses, questions, liveByProgramId]);

  // Enrich all 76 rows with live 2569 fields
  const enrichedAllRows = useMemo<EnrichedProgramRow[]>(() => {
    return THREE_YEAR_PROGRAM_DATA.map((r) => {
      const live = liveByProgramId[r.program_id];
      const AVG_2569 = live?.AVG_2569 ?? null;
      const diff_2569_2568 =
        AVG_2569 !== null && r.AVG_2568 !== null ? AVG_2569 - r.AVG_2568 : null;
      return {
        ...r,
        Y69_CUR: live?.Y69_CUR ?? null,
        Y69_TL: live?.Y69_TL ?? null,
        Y69_SVC: live?.Y69_SVC ?? null,
        Y69_STAFF: live?.Y69_STAFF ?? null,
        Y69_FAC: live?.Y69_FAC ?? null,
        AVG_2569,
        n_2569: live?.count ?? 0,
        diff_2569_2568
      };
    });
  }, [liveByProgramId]);

  // Unique unit list for dropdown (preserving CSV order)
  const unitOptions = useMemo(() => {
    const map = new Map<string, string>();
    THREE_YEAR_PROGRAM_DATA.forEach((r) => {
      if (!map.has(r.unit_code)) map.set(r.unit_code, r.unit_name_th);
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, []);

  // Dataset respecting duplicate toggle (used for overall stats & faculty summary)
  const baseScopedRows = useMemo(
    () =>
      enrichedAllRows.filter((r) => (includeDuplicates ? true : r.count_once === 1)),
    [enrichedAllRows, includeDuplicates]
  );

  // Filtered rows (applies unit, level, status, search)
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseScopedRows.filter((r) => {
      if (selectedUnit !== 'all' && r.unit_code !== selectedUnit) return false;
      if (selectedLevel !== 'all' && r.level_th !== selectedLevel) return false;
      if (selectedStatus !== 'all' && r.status !== selectedStatus) return false;
      if (q) {
        const hay = `${r.program_id} ${r.program_name} ${r.unit_name_th} ${r.unit_code} ${r.name_2567} ${r.name_2568} ${r.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseScopedRows, selectedUnit, selectedLevel, selectedStatus, searchQuery]);

  // Sorted rows for detail table
  const sortedRows = useMemo(() => {
    const list = [...filteredRows];
    list.sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (typeof av === 'string' || typeof bv === 'string') {
        const res = String(av || '').localeCompare(String(bv || ''), 'th');
        return sortDir === 'asc' ? res : -res;
      }
      const aNull = av === null || av === undefined;
      const bNull = bv === null || bv === undefined;
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return list;
  }, [filteredRows, sortField, sortDir]);

  // Scope summary KPIs (respects current filters so cards update live!)
  const summaryStats = useMemo(() => {
    const comparable = filteredRows.filter((r) => r.status === 'เทียบได้');
    const only67 = filteredRows.filter((r) => r.status === 'มีเฉพาะปี 2567').length;
    const only68 = filteredRows.filter((r) => r.status === 'มีเฉพาะปี 2568').length;

    const avg67All = meanOf(filteredRows.map((r) => r.AVG_2567));
    const n67All = filteredRows.filter((r) => r.AVG_2567 !== null).length;

    const avg68All = meanOf(filteredRows.map((r) => r.AVG_2568));
    const n68All = filteredRows.filter((r) => r.AVG_2568 !== null).length;

    const avg67Comp = meanOf(comparable.map((r) => r.AVG_2567));
    const avg68Comp = meanOf(comparable.map((r) => r.AVG_2568));
    const diffAvgComp = meanOf(comparable.map((r) => r.diff_AVG));
    const diffCurComp = meanOf(comparable.map((r) => r.diff_CUR));
    const diffFacComp = meanOf(comparable.map((r) => r.diff_FAC));

    const improved = comparable.filter((r) => (r.diff_AVG ?? 0) > 0).length;
    const declined = comparable.filter((r) => (r.diff_AVG ?? 0) < 0).length;

    // Live 2569 scoped to current unit/level filter when filtering, or university-wide when unfiltered
    const isUnfiltered = selectedUnit === 'all' && selectedLevel === 'all' && selectedStatus === 'all' && !searchQuery.trim();
    const avg69Scoped = isUnfiltered
      ? overallLive2569.AVG_2569
      : meanOf(filteredRows.map((r) => r.AVG_2569));
    const n69Scoped = isUnfiltered
      ? overallLive2569.count
      : filteredRows.reduce((s, r) => s + r.n_2569, 0);
    const n69Programs = filteredRows.filter((r) => r.AVG_2569 !== null).length;

    return {
      totalRows: filteredRows.length,
      comparableCount: comparable.length,
      only67,
      only68,
      avg67All,
      n67All,
      avg68All,
      n68All,
      avg67Comp,
      avg68Comp,
      diffAvgComp,
      diffCurComp,
      diffFacComp,
      improved,
      declined,
      avg69Scoped,
      n69Scoped,
      n69Programs
    };
  }, [filteredRows, selectedUnit, selectedLevel, selectedStatus, searchQuery, overallLive2569]);

  // Faculty / Unit aggregation table (15 units)
  const facultySummary = useMemo(() => {
    const groups = new Map<string, EnrichedProgramRow[]>();
    baseScopedRows.forEach((r) => {
      if (selectedLevel !== 'all' && r.level_th !== selectedLevel) return;
      const list = groups.get(r.unit_code) || [];
      list.push(r);
      groups.set(r.unit_code, list);
    });

    return Array.from(groups.entries())
      .map(([code, items]) => {
        const unitName = items[0].unit_name_th;
        const comp = items.filter((i) => i.status === 'เทียบได้');
        const avg67 = meanOf(items.map((i) => i.AVG_2567));
        const avg68 = meanOf(items.map((i) => i.AVG_2568));
        const avg69 = meanOf(items.map((i) => i.AVG_2569));
        const n69 = items.reduce((s, i) => s + i.n_2569, 0);
        const diffAvg = meanOf(comp.map((i) => i.diff_AVG));
        const diffCur = meanOf(comp.map((i) => i.diff_CUR));
        const diffFac = meanOf(comp.map((i) => i.diff_FAC));

        const y67_mgt = meanOf(items.map((i) => i.Y67_MGT));
        const y67_fac = meanOf(items.map((i) => i.Y67_FAC));
        const y67_art = meanOf(items.map((i) => i.Y67_ART));
        const y67_id = meanOf(items.map((i) => i.Y67_ID));
        const y67_foc = meanOf(items.map((i) => i.Y67_FOC));

        const y68_cur = meanOf(items.map((i) => i.Y68_CUR));
        const y68_tl = meanOf(items.map((i) => i.Y68_TL));
        const y68_svc = meanOf(items.map((i) => i.Y68_SVC));
        const y68_staff = meanOf(items.map((i) => i.Y68_STAFF));
        const y68_fac = meanOf(items.map((i) => i.Y68_FAC));

        const y69_cur = meanOf(items.map((i) => i.Y69_CUR));
        const y69_tl = meanOf(items.map((i) => i.Y69_TL));
        const y69_svc = meanOf(items.map((i) => i.Y69_SVC));
        const y69_staff = meanOf(items.map((i) => i.Y69_STAFF));
        const y69_fac = meanOf(items.map((i) => i.Y69_FAC));

        return {
          unit_code: code,
          unit_name_th: unitName,
          shortName: shortUnitName(unitName),
          totalPrograms: items.length,
          comparableCount: comp.length,
          only67: items.filter((i) => i.status === 'มีเฉพาะปี 2567').length,
          only68: items.filter((i) => i.status === 'มีเฉพาะปี 2568').length,
          avg67: avg67 !== null ? Number(avg67.toFixed(2)) : null,
          avg68: avg68 !== null ? Number(avg68.toFixed(2)) : null,
          avg69: avg69 !== null ? Number(avg69.toFixed(2)) : null,
          n69,
          diffAvg,
          diffCur,
          diffFac,
          y67_mgt,
          y67_fac,
          y67_art,
          y67_id,
          y67_foc,
          y68_cur,
          y68_tl,
          y68_svc,
          y68_staff,
          y68_fac,
          y69_cur,
          y69_tl,
          y69_svc,
          y69_staff,
          y69_fac
        };
      })
      .sort((a, b) => (b.avg68 ?? 0) - (a.avg68 ?? 0));
  }, [baseScopedRows, selectedLevel]);

  // Overall benchmark row matching the faculty table scope (respects selectedLevel & includeDuplicates)
  const facultyTotals = useMemo(() => {
    const items = baseScopedRows.filter((r) => selectedLevel === 'all' || r.level_th === selectedLevel);
    const comp = items.filter((i) => i.status === 'เทียบได้');
    return {
      totalPrograms: items.length,
      comparableCount: comp.length,
      avg67: meanOf(items.map((i) => i.AVG_2567)),
      avg68: meanOf(items.map((i) => i.AVG_2568)),
      avg69: meanOf(items.map((i) => i.AVG_2569)),
      n69: items.reduce((s, i) => s + i.n_2569, 0),
      diffAvg: meanOf(comp.map((i) => i.diff_AVG)),
      diffCur: meanOf(comp.map((i) => i.diff_CUR)),
      diffFac: meanOf(comp.map((i) => i.diff_FAC)),
      y67_mgt: meanOf(items.map((i) => i.Y67_MGT)),
      y67_fac: meanOf(items.map((i) => i.Y67_FAC)),
      y67_art: meanOf(items.map((i) => i.Y67_ART)),
      y67_id: meanOf(items.map((i) => i.Y67_ID)),
      y67_foc: meanOf(items.map((i) => i.Y67_FOC)),
      y68_cur: meanOf(items.map((i) => i.Y68_CUR)),
      y68_tl: meanOf(items.map((i) => i.Y68_TL)),
      y68_svc: meanOf(items.map((i) => i.Y68_SVC)),
      y68_staff: meanOf(items.map((i) => i.Y68_STAFF)),
      y68_fac: meanOf(items.map((i) => i.Y68_FAC)),
      y69_cur: meanOf(items.map((i) => i.Y69_CUR)),
      y69_tl: meanOf(items.map((i) => i.Y69_TL)),
      y69_svc: meanOf(items.map((i) => i.Y69_SVC)),
      y69_staff: meanOf(items.map((i) => i.Y69_STAFF)),
      y69_fac: meanOf(items.map((i) => i.Y69_FAC))
    };
  }, [baseScopedRows, selectedLevel]);

  // Dimension comparison chart data (Comparable 2 dimensions + full 5 dimensions of 2568 vs 2569)
  const dimensionProfileData = useMemo(() => {
    const isUnfiltered = selectedUnit === 'all' && selectedLevel === 'all' && selectedStatus === 'all' && !searchQuery.trim();
    const y67Mgt = meanOf(filteredRows.map((r) => r.Y67_MGT));
    const y67Fac = meanOf(filteredRows.map((r) => r.Y67_FAC));
    const y68Cur = meanOf(filteredRows.map((r) => r.Y68_CUR));
    const y68Tl = meanOf(filteredRows.map((r) => r.Y68_TL));
    const y68Svc = meanOf(filteredRows.map((r) => r.Y68_SVC));
    const y68Staff = meanOf(filteredRows.map((r) => r.Y68_STAFF));
    const y68Fac = meanOf(filteredRows.map((r) => r.Y68_FAC));

    const y69Cur = isUnfiltered ? overallLive2569.Y69_CUR : meanOf(filteredRows.map((r) => r.Y69_CUR));
    const y69Tl = isUnfiltered ? overallLive2569.Y69_TL : meanOf(filteredRows.map((r) => r.Y69_TL));
    const y69Svc = isUnfiltered ? overallLive2569.Y69_SVC : meanOf(filteredRows.map((r) => r.Y69_SVC));
    const y69Staff = isUnfiltered ? overallLive2569.Y69_STAFF : meanOf(filteredRows.map((r) => r.Y69_STAFF));
    const y69Fac = isUnfiltered ? overallLive2569.Y69_FAC : meanOf(filteredRows.map((r) => r.Y69_FAC));

    const round = (v: number | null) => (v !== null ? Number(v.toFixed(2)) : null);

    return [
      {
        dimension: isTH ? '1. หลักสูตร / บริหาร' : '1. Curriculum / Mgt',
        y2567: round(y67Mgt),
        y2568: round(y68Cur),
        y2569: round(y69Cur),
        comparable67: true
      },
      {
        dimension: isTH ? '2. การเรียนการสอน' : '2. Teaching & Learning',
        y2567: null,
        y2568: round(y68Tl),
        y2569: round(y69Tl),
        comparable67: false
      },
      {
        dimension: isTH ? '3. ข้อร้องเรียนและบริการ' : '3. Services & Complaints',
        y2567: null,
        y2568: round(y68Svc),
        y2569: round(y69Svc),
        comparable67: false
      },
      {
        dimension: isTH ? '4. บริหารอาจารย์' : '4. Faculty Management',
        y2567: null,
        y2568: round(y68Staff),
        y2569: round(y69Staff),
        comparable67: false
      },
      {
        dimension: isTH ? '5. สิ่งสนับสนุน' : '5. Facilities & Support',
        y2567: round(y67Fac),
        y2568: round(y68Fac),
        y2569: round(y69Fac),
        comparable67: true
      }
    ];
  }, [filteredRows, selectedUnit, selectedLevel, selectedStatus, searchQuery, overallLive2569, isTH]);

  // Year 2567 unique 3 dimensions (ART, ID, FOC) for completeness
  const y2567BaselineDimensions = useMemo(() => {
    return [
      { label: isTH ? 'การบริหารจัดการหลักสูตร (MGT)' : 'Curriculum Management (MGT)', val: meanOf(filteredRows.map((r) => r.Y67_MGT)) },
      { label: isTH ? 'สิ่งสนับสนุนการเรียนการสอน (FAC)' : 'Facilities & Support (FAC)', val: meanOf(filteredRows.map((r) => r.Y67_FAC)) },
      { label: isTH ? 'ศิลปะและสร้างสรรค์ (ART)' : 'Arts / Creative (ART)', val: meanOf(filteredRows.map((r) => r.Y67_ART)) },
      { label: isTH ? 'อัตลักษณ์ (ID)' : 'Identity (ID)', val: meanOf(filteredRows.map((r) => r.Y67_ID)) },
      { label: isTH ? 'ความมุ่งเน้น (FOC)' : 'Focus (FOC)', val: meanOf(filteredRows.map((r) => r.Y67_FOC)) }
    ];
  }, [filteredRows, isTH]);

  // Top 5 Improved and Top 5 Declined (2567 -> 2568)
  const movers = useMemo(() => {
    const comp = filteredRows.filter(
      (r) => r.status === 'เทียบได้' && r.diff_AVG !== null
    );
    const byDiffDesc = [...comp].sort((a, b) => (b.diff_AVG ?? 0) - (a.diff_AVG ?? 0));
    const improved = byDiffDesc.filter((r) => (r.diff_AVG ?? 0) > 0).slice(0, 5);
    const declined = [...byDiffDesc]
      .reverse()
      .filter((r) => (r.diff_AVG ?? 0) < 0)
      .slice(0, 5);
    return { improved, declined };
  }, [filteredRows]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'program_name' || field === 'unit_name_th' || field === 'level_th' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown size={12} className="text-slate-400 shrink-0" />;
    return sortDir === 'asc'
      ? <ArrowUp size={12} className="text-[#003399] shrink-0" />
      : <ArrowDown size={12} className="text-[#003399] shrink-0" />;
  };

  const resetFilters = () => {
    setSelectedUnit('all');
    setSelectedLevel('all');
    setSelectedStatus('all');
    setSearchQuery('');
  };

  const hasActiveFilters =
    selectedUnit !== 'all' || selectedLevel !== 'all' || selectedStatus !== 'all' || searchQuery.trim() !== '';

  // Export merged 3-year CSV (Excel UTF-8 BOM ready)
  const handleExportMergedCSV = () => {
    const headers = [
      'program_id',
      'unit_code',
      'unit_name_th',
      'level_th',
      'program_name',
      'status',
      'count_once',
      'AVG_2567',
      'AVG_2568',
      'diff_AVG_68_67',
      'diff_CUR_68_67',
      'diff_FAC_68_67',
      'Y67_MGT',
      'Y67_FAC',
      'Y67_ART',
      'Y67_ID',
      'Y67_FOC',
      'Y68_CUR',
      'Y68_TL',
      'Y68_SVC',
      'Y68_STAFF',
      'Y68_FAC',
      'AVG_2569_LIVE',
      'n_2569',
      'Y69_CUR',
      'Y69_TL',
      'Y69_SVC',
      'Y69_STAFF',
      'Y69_FAC',
      'note'
    ];

    const esc = (v: unknown) => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };

    const lines = [
      headers.join(','),
      ...sortedRows.map((r) =>
        [
          r.program_id,
          r.unit_code,
          r.unit_name_th,
          r.level_th,
          r.program_name,
          r.status,
          r.count_once,
          r.AVG_2567 !== null ? r.AVG_2567.toFixed(4) : '',
          r.AVG_2568 !== null ? r.AVG_2568.toFixed(4) : '',
          r.diff_AVG !== null ? r.diff_AVG.toFixed(4) : '',
          r.diff_CUR !== null ? r.diff_CUR.toFixed(4) : '',
          r.diff_FAC !== null ? r.diff_FAC.toFixed(4) : '',
          r.Y67_MGT ?? '',
          r.Y67_FAC ?? '',
          r.Y67_ART ?? '',
          r.Y67_ID ?? '',
          r.Y67_FOC ?? '',
          r.Y68_CUR ?? '',
          r.Y68_TL ?? '',
          r.Y68_SVC ?? '',
          r.Y68_STAFF ?? '',
          r.Y68_FAC ?? '',
          r.AVG_2569 !== null ? r.AVG_2569.toFixed(4) : '',
          r.n_2569,
          r.Y69_CUR !== null ? r.Y69_CUR.toFixed(4) : '',
          r.Y69_TL !== null ? r.Y69_TL.toFixed(4) : '',
          r.Y69_SVC !== null ? r.Y69_SVC.toFixed(4) : '',
          r.Y69_STAFF !== null ? r.Y69_STAFF.toFixed(4) : '',
          r.Y69_FAC !== null ? r.Y69_FAC.toFixed(4) : '',
          r.note
        ]
          .map(esc)
          .join(',')
      )
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bu_faculty_survey_3year_2567_2569_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(
      isTH ? 'ส่งออกไฟล์รายงานเปรียบเทียบ 3 ปี (CSV) เรียบร้อยแล้ว' : 'Exported 3-year comparison CSV.'
    );
  };

  const duplicateCountTotal = THREE_YEAR_PROGRAM_DATA.filter((r) => r.count_once === 0).length;
  const uniqueCountTotal = THREE_YEAR_PROGRAM_DATA.filter((r) => r.count_once === 1).length;
  const comparablePercent =
    summaryStats.comparableCount > 0
      ? ((summaryStats.improved / summaryStats.comparableCount) * 100).toFixed(1)
      : '0.0';

  const barColors2568 = '#003399';
  const barColors2567 = '#94a3b8';
  const barColors2569 = '#059669';

  return (
    <div className="space-y-8">
      {/* Header & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
              {isTH ? 'รายงานเปรียบเทียบ 3 ปี (2567 - 2569)' : '3-Year Comparison Report (2567 - 2569)'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
              {isTH
                ? 'เปรียบเทียบผลความพึงพอใจอาจารย์รายหลักสูตรและรายคณะ จากฐานข้อมูลปีการศึกษา 2567 และ 2568 (ไฟล์ CSV ต้นฉบับ) เชื่อมต่อกับผลประเมินจริงปี 2569 ในระบบแบบเรียลไทม์'
                : 'Program and faculty satisfaction comparison combining baseline 2567–2568 CSV records with live 2569 survey responses.'}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums pt-0.5">
              <span>{uniqueCountTotal} {isTH ? 'หลักสูตรไม่ซ้ำ' : 'unique programs'}</span>
              <span aria-hidden="true">·</span>
              <span>{isTH ? 'เทียบได้ 2 ปี' : 'Comparable'}: {THREE_YEAR_PROGRAM_DATA.filter((r) => r.count_once === 1 && r.status === 'เทียบได้').length}</span>
              <span aria-hidden="true">·</span>
              <span>{isTH ? 'เฉพาะ 2567' : '2567 only'}: {THREE_YEAR_PROGRAM_DATA.filter((r) => r.count_once === 1 && r.status === 'มีเฉพาะปี 2567').length}</span>
              <span aria-hidden="true">·</span>
              <span>{isTH ? 'เฉพาะ 2568' : '2568 only'}: {THREE_YEAR_PROGRAM_DATA.filter((r) => r.count_once === 1 && r.status === 'มีเฉพาะปี 2568').length}</span>
              <span aria-hidden="true">·</span>
              <span>{isTH ? 'รายการซ้ำบัณฑิตวิทยาลัยที่กันออก' : 'Duplicate GRAD rows excluded'}: {duplicateCountTotal}</span>
            </div>
          </div>

          <div className="print:hidden flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={THREE_YEAR_SOURCE_CSV_URL}
              download="faculty_survey_programs_2567_2568.csv"
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet size={14} />
              <span>{isTH ? 'CSV ต้นฉบับ' : 'Source CSV'}</span>
            </a>
            <button
              type="button"
              onClick={handleExportMergedCSV}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-[#003399] border border-blue-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Download size={14} />
              <span>{isTH ? 'ส่งออกตาราง 3 ปี' : 'Export 3-Year CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-[#003399] hover:bg-blue-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Printer size={14} />
              <span>{isTH ? 'พิมพ์รายงาน' : 'Print'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="print:hidden pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 space-y-1">
            <label className="text-xs font-medium text-slate-600 block">
              {isTH ? 'คณะ / หน่วยงาน' : 'Faculty / Unit'}
            </label>
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-[#003399]/30 focus:border-[#003399] outline-none"
            >
              <option value="all">{isTH ? 'ทุกคณะ / หน่วยงาน (15 แห่ง)' : 'All Units (15)'}</option>
              {unitOptions.map((u) => (
                <option key={u.code} value={u.code}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-xs font-medium text-slate-600 block">
              {isTH ? 'ระดับการศึกษา' : 'Degree Level'}
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-[#003399]/30 focus:border-[#003399] outline-none"
            >
              <option value="all">{isTH ? 'ทุกระดับ' : 'All Levels'}</option>
              <option value="ปริญญาตรี">{isTH ? 'ปริญญาตรี' : 'Bachelor'}</option>
              <option value="ปริญญาโท">{isTH ? 'ปริญญาโท' : 'Master'}</option>
              <option value="ปริญญาเอก">{isTH ? 'ปริญญาเอก' : 'Doctorate'}</option>
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-xs font-medium text-slate-600 block">
              {isTH ? 'สถานะการเทียบ' : 'Status'}
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-[#003399]/30 focus:border-[#003399] outline-none"
            >
              <option value="all">{isTH ? 'ทุกสถานะ' : 'All Statuses'}</option>
              <option value="เทียบได้">{isTH ? 'เทียบได้ (ทั้ง 2 ปี)' : 'Comparable'}</option>
              <option value="มีเฉพาะปี 2567">{isTH ? 'มีเฉพาะปี 2567' : '2567 Only'}</option>
              <option value="มีเฉพาะปี 2568">{isTH ? 'มีเฉพาะปี 2568' : '2568 Only'}</option>
            </select>
          </div>

          <div className="lg:col-span-3 space-y-1">
            <label className="text-xs font-medium text-slate-600 block">
              {isTH ? 'ค้นหาสาขาวิชา / รหัส / หมายเหตุ' : 'Search Program / Code / Note'}
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isTH ? 'เช่น วิทยาการคอมพิวเตอร์, TI-B01...' : 'e.g., Computer Science, TI-B01...'}
                className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-[#003399]/30 focus:border-[#003399] outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-2 flex items-center justify-end gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <RotateCcw size={13} />
                <span>{isTH ? 'ล้างตัวกรอง' : 'Reset'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Secondary data toggles */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeDuplicates}
              onChange={(e) => setIncludeDuplicates(e.target.checked)}
              className="rounded border-slate-300 text-[#003399] focus:ring-[#003399]"
            />
            <span>
              {isTH
                ? `แสดงรายการซ้ำบัณฑิตวิทยาลัยด้วย (count_once = 0 จำนวน ${duplicateCountTotal} แถว)`
                : `Include duplicate Graduate School rows (count_once = 0, ${duplicateCountTotal} rows)`}
            </span>
          </label>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setLiveScope('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                liveScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isTH ? `คำตอบจริงทั้งหมด → ปี 2569 (${responses.length})` : `All Live → 2569 (${responses.length})`}
            </button>
            <button
              type="button"
              onClick={() => setLiveScope('2569')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                liveScope === '2569' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isTH ? `เฉพาะปีการศึกษา 2569 (${responses2569Only.length})` : `Year 2569 Only (${responses2569Only.length})`}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip — Single Elevation Flat Hairline Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            {isTH ? 'ค่าเฉลี่ยรวม ปี 2567' : 'Overall Mean 2567'}
          </div>
          <div className="text-3xl font-bold text-slate-700 tabular-nums">
            {fmt(summaryStats.avg67All)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {summaryStats.n67All} {isTH ? 'หลักสูตร' : 'programs'}
            {summaryStats.avg67Comp !== null && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{isTH ? 'ชุดเทียบได้' : 'comp.'} {fmt(summaryStats.avg67Comp)}</span>
              </>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            {isTH ? 'ค่าเฉลี่ยรวม ปี 2568' : 'Overall Mean 2568'}
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-3xl font-bold text-[#003399] tabular-nums">
              {fmt(summaryStats.avg68All)}
            </span>
            {summaryStats.diffAvgComp !== null && (
              <span className={`text-sm tabular-nums ${diffTextClass(summaryStats.diffAvgComp)}`}>
                {fmtDiff(summaryStats.diffAvgComp)}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {summaryStats.n68All} {isTH ? 'หลักสูตร' : 'programs'}
            <span aria-hidden="true"> · </span>
            <span>{isTH ? 'เทียบกับ 2567 (ชุดเทียบได้)' : 'vs 2567 comparable'}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            {isTH ? 'ค่าเฉลี่ยรวม ปี 2569 (ระบบจริง)' : 'Overall Mean 2569 (Live)'}
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className={`text-3xl font-bold tabular-nums ${summaryStats.avg69Scoped !== null ? 'text-emerald-700' : 'text-slate-400'}`}>
              {fmt(summaryStats.avg69Scoped)}
            </span>
            {summaryStats.avg69Scoped !== null && summaryStats.avg68All !== null && (
              <span className={`text-sm tabular-nums ${diffTextClass(summaryStats.avg69Scoped - summaryStats.avg68All)}`}>
                {fmtDiff(summaryStats.avg69Scoped - summaryStats.avg68All)}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {summaryStats.n69Scoped > 0
              ? (isTH
                  ? `จากคำตอบจริง ${summaryStats.n69Scoped} รายการ · จับคู่ ${summaryStats.n69Programs} หลักสูตร`
                  : `${summaryStats.n69Scoped} live responses · ${summaryStats.n69Programs} matched`)
              : (isTH ? 'รอข้อมูลผู้ตอบปี 2569 จากฐานข้อมูล' : 'Awaiting live 2569 responses')}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">
            {isTH ? 'แนวโน้มหลักสูตร (2567 → 2568)' : 'Program Trend (2567 → 2568)'}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums">
              {summaryStats.improved}
            </span>
            <span className="text-xs font-medium text-emerald-700">
              {isTH ? 'ดีขึ้น' : 'improved'} ({comparablePercent}%)
            </span>
            <span aria-hidden="true" className="text-slate-300">/</span>
            <span className="text-sm font-semibold text-rose-700 tabular-nums">
              {summaryStats.declined} {isTH ? 'ลดลง' : 'down'}
            </span>
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {isTH ? 'หลักสูตร' : 'CUR'} {fmtDiff(summaryStats.diffCurComp)}
            <span aria-hidden="true"> · </span>
            {isTH ? 'สิ่งสนับสนุน' : 'FAC'} {fmtDiff(summaryStats.diffFacComp)}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Chart 1: Faculty Average Comparison */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {isTH ? 'เปรียบเทียบค่าเฉลี่ยรายคณะ / หน่วยงาน' : 'Mean Score Comparison by Faculty / Unit'}
              </h3>
              <p className="text-xs text-slate-500">
                {isTH
                  ? 'เรียงจากคะแนนเฉลี่ยปี 2568 สูงสุดไปต่ำสุด (เฉพาะรายการที่ไม่นับซ้ำเมื่อปิดตัวเลือกซ้ำ)'
                  : 'Sorted by 2568 mean score descending (scale 1.00–5.00)'}
              </p>
            </div>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={facultySummary}
                margin={{ top: 8, right: 12, left: -12, bottom: 52 }}
                barGap={2}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="unit_code"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  angle={-30}
                  textAnchor="end"
                  interval={0}
                  height={56}
                />
                <YAxis
                  domain={[2.5, 5]}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => v.toFixed(1)}
                />
                <Tooltip
                  formatter={(value: any, name: any) => [
                    typeof value === 'number' ? value.toFixed(2) : '—',
                    name
                  ]}
                  labelFormatter={(label) => {
                    const found = facultySummary.find((f) => f.unit_code === label);
                    return found ? `${found.unit_code} — ${found.unit_name_th} (${found.totalPrograms} หลักสูตร)` : label;
                  }}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <ReferenceLine y={4.0} stroke="#cbd5e1" strokeDasharray="4 4" />
                <Bar dataKey="avg67" name={isTH ? 'ปี 2567' : '2567'} fill={barColors2567} radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="avg68" name={isTH ? 'ปี 2568' : '2568'} fill={barColors2568} radius={[3, 3, 0, 0]} maxBarSize={18} />
                {overallLive2569.count > 0 && (
                  <Bar dataKey="avg69" name={isTH ? 'ปี 2569 (จริง)' : '2569 (Live)'} fill={barColors2569} radius={[3, 3, 0, 0]} maxBarSize={18} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Dimension Breakdown */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isTH ? 'เปรียบเทียบรายด้าน (5 ด้านหลัก)' : 'Dimension-Level Comparison'}
            </h3>
            <p className="text-xs text-slate-500">
              {isTH
                ? 'ปี 2567 เทียบข้ามโครงสร้างได้โดยตรง 2 ด้าน (หลักสูตร/บริหาร และ สิ่งสนับสนุน)'
                : '2567 maps directly on Curriculum/Management and Facilities & Support'}
            </p>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dimensionProfileData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 4, bottom: 8 }}
                barGap={3}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[3, 5]}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => v.toFixed(1)}
                />
                <YAxis
                  type="category"
                  dataKey="dimension"
                  width={132}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip
                  formatter={(value: any, name: any) => [
                    typeof value === 'number' ? value.toFixed(2) : 'ไม่มีข้อมูลปีนี้',
                    name
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="y2567" name={isTH ? 'ปี 2567' : '2567'} fill={barColors2567} radius={[0, 3, 3, 0]} maxBarSize={14} />
                <Bar dataKey="y2568" name={isTH ? 'ปี 2568' : '2568'} fill={barColors2568} radius={[0, 3, 3, 0]} maxBarSize={14} />
                {overallLive2569.count > 0 && (
                  <Bar dataKey="y2569" name={isTH ? 'ปี 2569 (จริง)' : '2569 (Live)'} fill={barColors2569} radius={[0, 3, 3, 0]} maxBarSize={14} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <div className="text-[11px] font-medium text-slate-500 mb-2">
              {isTH ? 'ค่าเฉลี่ยทั้ง 5 ด้านของฐานข้อมูลปี 2567 (เพื่อการอ้างอิง):' : 'All 5 baseline dimensions in 2567 (reference):'}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 tabular-nums">
              {y2567BaselineDimensions.map((d) => (
                <span key={d.label}>
                  <span className="text-slate-500">{d.label}:</span>{' '}
                  <strong className="font-semibold text-slate-900">{fmt(d.val)}</strong>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Top Movers: 5 Improved & 5 Declined (2567 -> 2568) */}
      {(movers.improved.length > 0 || movers.declined.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {isTH ? '5 อันดับหลักสูตรที่พัฒนาขึ้นสูงสุด (2567 → 2568)' : 'Top 5 Most Improved Programs (2567 → 2568)'}
              </h3>
              <span className="text-xs text-emerald-700 font-medium">
                {isTH ? 'ส่วนต่างค่าเฉลี่ยรวม' : 'Mean Δ'}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {movers.improved.map((r) => (
                <div
                  key={r.program_id}
                  onClick={() => {
                    setTableView('programs');
                    setExpandedRowId(r.program_id);
                    setSearchQuery(r.program_id);
                  }}
                  className="py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{r.program_name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {r.unit_code} · {r.level_th} · {fmt(r.AVG_2567)} → {fmt(r.AVG_2568)}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                    {fmtDiff(r.diff_AVG)}
                  </div>
                </div>
              ))}
              {movers.improved.length === 0 && (
                <p className="text-xs text-slate-500 py-4">{isTH ? 'ไม่มีหลักสูตรที่มีคะแนนเพิ่มขึ้นในเงื่อนไขที่เลือก' : 'No improved programs in current filter.'}</p>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {isTH ? '5 อันดับหลักสูตรที่คะแนนลดลงมากที่สุด (2567 → 2568)' : 'Top 5 Declined Programs (2567 → 2568)'}
              </h3>
              <span className="text-xs text-rose-700 font-medium">
                {isTH ? 'ควรเฝ้าระวัง / ทบทวน' : 'Priority Review'}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {movers.declined.map((r) => (
                <div
                  key={r.program_id}
                  onClick={() => {
                    setTableView('programs');
                    setExpandedRowId(r.program_id);
                    setSearchQuery(r.program_id);
                  }}
                  className="py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{r.program_name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {r.unit_code} · {r.level_th} · {fmt(r.AVG_2567)} → {fmt(r.AVG_2568)}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-rose-700 tabular-nums shrink-0">
                    {fmtDiff(r.diff_AVG)}
                  </div>
                </div>
              ))}
              {movers.declined.length === 0 && (
                <p className="text-xs text-slate-500 py-4">{isTH ? 'ไม่มีหลักสูตรที่คะแนนลดลงในเงื่อนไขที่เลือก' : 'No declined programs in current filter.'}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tables Section: Toggle between Faculty Summary & Program Detail */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {tableView === 'faculty'
                ? (isTH ? 'ตารางสรุปผลเปรียบเทียบรายคณะ / หน่วยงาน' : 'Faculty / Unit Comparison Table')
                : (isTH ? `ตารางเปรียบเทียบรายหลักสูตร (${sortedRows.length} รายการ)` : `Program Comparison Table (${sortedRows.length} rows)`)}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tableView === 'faculty'
                ? (isTH ? 'แสดงค่าเฉลี่ยรายด้านและภาพรวมแต่ละคณะ · คลิกที่แถวคณะเพื่อขยายดูครบทุกปี หรือกดเจาะลึกดูรายหลักสูตร' : 'Dimension averages by faculty · Click any row to expand all 3 years or drill down')
                : (isTH ? 'คลิกที่แถวหลักสูตรเพื่อดูคะแนนย่อยครบทั้ง 5 ด้านของปี 2567, 2568 และ 2569 พร้อมหมายเหตุ' : 'Click any program row to expand 5-dimension scores and notes')}
            </p>
          </div>

          <div className="print:hidden flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {tableView === 'faculty' && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {([
                  { id: 'y2568', th: 'รายด้าน 2568', en: '2568 Dims' },
                  { id: 'y2567', th: 'รายด้าน 2567', en: '2567 Dims' },
                  { id: 'y2569', th: 'รายด้าน 2569', en: '2569 Dims' },
                  { id: 'compare', th: 'เทียบ 3 ปี (Δ)', en: '3-Yr Compare' }
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFacultyDimMode(m.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      facultyDimMode === m.id ? 'bg-white text-[#003399] shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isTH ? m.th : m.en}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTableView('faculty')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tableView === 'faculty' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isTH ? `สรุปรายคณะ (${facultySummary.length})` : `By Faculty (${facultySummary.length})`}
              </button>
              <button
                type="button"
                onClick={() => setTableView('programs')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tableView === 'programs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isTH ? `รายหลักสูตร (${sortedRows.length})` : `By Program (${sortedRows.length})`}
              </button>
            </div>
          </div>
        </div>

        {/* View 1: Faculty Summary Table */}
        {tableView === 'faculty' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                {facultyDimMode === 'compare' && (
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold">
                    <th className="py-3 px-4 text-left">{isTH ? 'คณะ / หน่วยงาน' : 'Faculty / Unit'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'หลักสูตร' : 'Progs'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'เทียบได้' : 'Comp.'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'เฉลี่ย 2567' : '2567 Avg'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'เฉลี่ย 2568' : '2568 Avg'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'Δ รวม' : 'Δ Avg'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'Δ หลักสูตร' : 'Δ CUR'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'Δ สิ่งสนับสนุน' : 'Δ FAC'}</th>
                    <th className="py-3 px-3 text-right">{isTH ? '2569 (n)' : '2569 (n)'}</th>
                    <th className="py-3 px-3 w-10"></th>
                  </tr>
                )}
                {facultyDimMode === 'y2568' && (
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold">
                    <th className="py-3 px-4 text-left">{isTH ? 'คณะ / หน่วยงาน' : 'Faculty / Unit'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'หลักสูตร' : 'Progs'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '1. ด้านหลักสูตร' : '1. Curriculum'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '2. การเรียนการสอน' : '2. Teaching'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '3. ร้องเรียน/บริการ' : '3. Services'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '4. บริหารอาจารย์' : '4. Staff Mgt'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '5. สิ่งสนับสนุน' : '5. Facilities'}</th>
                    <th className="py-3 px-3 text-right text-[#003399]">{isTH ? 'เฉลี่ยรวม 2568' : '2568 Avg'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'Δ จาก 67' : 'Δ vs 67'}</th>
                    <th className="py-3 px-3 w-10"></th>
                  </tr>
                )}
                {facultyDimMode === 'y2567' && (
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold">
                    <th className="py-3 px-4 text-left">{isTH ? 'คณะ / หน่วยงาน' : 'Faculty / Unit'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'หลักสูตร' : 'Progs'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'บริหารหลักสูตร (MGT)' : 'MGT'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'สิ่งสนับสนุน (FAC)' : 'FAC'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'ศิลปะ/สร้างสรรค์ (ART)' : 'ART'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'อัตลักษณ์ (ID)' : 'ID'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'ความมุ่งเน้น (FOC)' : 'FOC'}</th>
                    <th className="py-3 px-3 text-right text-slate-900">{isTH ? 'เฉลี่ยรวม 2567' : '2567 Avg'}</th>
                    <th className="py-3 px-3 w-10"></th>
                  </tr>
                )}
                {facultyDimMode === 'y2569' && (
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold">
                    <th className="py-3 px-4 text-left">{isTH ? 'คณะ / หน่วยงาน' : 'Faculty / Unit'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'คำตอบ (n)' : 'Responses'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '1. ด้านหลักสูตร' : '1. Curriculum'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '2. การเรียนการสอน' : '2. Teaching'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '3. ร้องเรียน/บริการ' : '3. Services'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '4. บริหารอาจารย์' : '4. Staff Mgt'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? '5. สิ่งสนับสนุน' : '5. Facilities'}</th>
                    <th className="py-3 px-3 text-right text-emerald-700">{isTH ? 'เฉลี่ยรวม 2569' : '2569 Avg'}</th>
                    <th className="py-3 px-2.5 text-right">{isTH ? 'Δ จาก 68' : 'Δ vs 68'}</th>
                    <th className="py-3 px-3 w-10"></th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {facultySummary.map((f) => {
                  const isExp = expandedUnitCode === f.unit_code;
                  const colSpan = facultyDimMode === 'y2567' ? 9 : 10;
                  const diff69vs68 = f.avg69 !== null && f.avg68 !== null ? f.avg69 - f.avg68 : null;

                  return (
                    <React.Fragment key={f.unit_code}>
                      <tr
                        onClick={() => setExpandedUnitCode(isExp ? null : f.unit_code)}
                        className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{f.unit_name_th}</div>
                          <div className="text-xs text-slate-500">
                            {f.unit_code}
                            {(f.only67 > 0 || f.only68 > 0) && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>
                                  {f.only67 > 0 ? `เฉพาะ 67: ${f.only67}` : ''}
                                  {f.only67 > 0 && f.only68 > 0 ? ' · ' : ''}
                                  {f.only68 > 0 ? `เฉพาะ 68: ${f.only68}` : ''}
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        {facultyDimMode === 'compare' && (
                          <>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{f.totalPrograms}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{f.comparableCount}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{fmt(f.avg67)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums font-semibold text-[#003399]">{fmt(f.avg68)}</td>
                            <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(f.diffAvg)}`}>{fmtDiff(f.diffAvg)}</td>
                            <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(f.diffCur)}`}>{fmtDiff(f.diffCur)}</td>
                            <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(f.diffFac)}`}>{fmtDiff(f.diffFac)}</td>
                            <td className="py-3 px-3 text-right tabular-nums">
                              {f.avg69 !== null ? (
                                <span className="font-semibold text-emerald-700">
                                  {fmt(f.avg69)} <span className="text-xs font-normal text-slate-500">({f.n69})</span>
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </>
                        )}

                        {facultyDimMode === 'y2568' && (
                          <>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{f.totalPrograms}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y68_cur)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y68_tl)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y68_svc)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y68_staff)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y68_fac)}</td>
                            <td className="py-3 px-3 text-right tabular-nums font-bold text-[#003399]">{fmt(f.avg68)}</td>
                            <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(f.diffAvg)}`}>{fmtDiff(f.diffAvg)}</td>
                          </>
                        )}

                        {facultyDimMode === 'y2567' && (
                          <>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{f.totalPrograms}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y67_mgt)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y67_fac)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y67_art)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y67_id)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y67_foc)}</td>
                            <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900">{fmt(f.avg67)}</td>
                          </>
                        )}

                        {facultyDimMode === 'y2569' && (
                          <>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{f.n69}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y69_cur)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y69_tl)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y69_svc)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y69_staff)}</td>
                            <td className="py-3 px-2.5 text-right tabular-nums text-slate-800">{fmt(f.y69_fac)}</td>
                            <td className="py-3 px-3 text-right tabular-nums font-bold text-emerald-700">{fmt(f.avg69)}</td>
                            <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(diff69vs68)}`}>{fmtDiff(diff69vs68)}</td>
                          </>
                        )}

                        <td className="py-3 px-3 text-center text-slate-400">
                          {isExp ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </td>
                      </tr>

                      {isExp && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={colSpan} className="px-4 sm:px-6 py-4 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                              <div className="space-y-1.5">
                                <div className="font-semibold text-slate-800 pb-1 border-b border-slate-200">
                                  {isTH ? 'เฉลี่ยรายด้าน ปี 2567' : '2567 Dimension Means'}
                                </div>
                                <div className="flex justify-between"><span>{isTH ? 'บริหารจัดการหลักสูตร (MGT)' : 'Management (MGT)'}</span><span className="tabular-nums font-medium">{fmt(f.y67_mgt)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'สิ่งสนับสนุนการเรียนการสอน (FAC)' : 'Facilities (FAC)'}</span><span className="tabular-nums font-medium">{fmt(f.y67_fac)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'ศิลปะและสร้างสรรค์ (ART)' : 'Arts (ART)'}</span><span className="tabular-nums font-medium">{fmt(f.y67_art)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'อัตลักษณ์ (ID)' : 'Identity (ID)'}</span><span className="tabular-nums font-medium">{fmt(f.y67_id)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'ความมุ่งเน้น (FOC)' : 'Focus (FOC)'}</span><span className="tabular-nums font-medium">{fmt(f.y67_foc)}</span></div>
                                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-slate-900">
                                  <span>{isTH ? 'เฉลี่ยรวม 2567' : '2567 Average'}</span>
                                  <span className="tabular-nums">{fmt(f.avg67)}</span>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="font-semibold text-[#003399] pb-1 border-b border-slate-200">
                                  {isTH ? 'เฉลี่ยรายด้าน ปี 2568' : '2568 Dimension Means'}
                                </div>
                                <div className="flex justify-between"><span>{isTH ? '1. ด้านหลักสูตร (CUR)' : '1. Curriculum (CUR)'}</span><span className="tabular-nums font-medium">{fmt(f.y68_cur)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '2. การเรียนการสอน (TL)' : '2. Teaching & Learning (TL)'}</span><span className="tabular-nums font-medium">{fmt(f.y68_tl)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '3. ข้อร้องเรียนและบริการ (SVC)' : '3. Services (SVC)'}</span><span className="tabular-nums font-medium">{fmt(f.y68_svc)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '4. บริหารอาจารย์ (STAFF)' : '4. Faculty Mgt (STAFF)'}</span><span className="tabular-nums font-medium">{fmt(f.y68_staff)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '5. สิ่งสนับสนุน (FAC)' : '5. Facilities (FAC)'}</span><span className="tabular-nums font-medium">{fmt(f.y68_fac)}</span></div>
                                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-[#003399]">
                                  <span>{isTH ? 'เฉลี่ยรวม 2568' : '2568 Average'}</span>
                                  <span className="tabular-nums">{fmt(f.avg68)}</span>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="font-semibold text-emerald-700 pb-1 border-b border-slate-200">
                                  {isTH ? `เฉลี่ยรายด้าน ปี 2569 (n = ${f.n69})` : `2569 Live Means (n = ${f.n69})`}
                                </div>
                                <div className="flex justify-between"><span>{isTH ? '1. ด้านหลักสูตร' : '1. Curriculum'}</span><span className="tabular-nums font-medium">{fmt(f.y69_cur)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '2. การเรียนการสอน' : '2. Teaching & Learning'}</span><span className="tabular-nums font-medium">{fmt(f.y69_tl)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '3. ข้อร้องเรียนและบริการ' : '3. Services'}</span><span className="tabular-nums font-medium">{fmt(f.y69_svc)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '4. บริหารอาจารย์' : '4. Faculty Mgt'}</span><span className="tabular-nums font-medium">{fmt(f.y69_staff)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '5. สิ่งสนับสนุน' : '5. Facilities'}</span><span className="tabular-nums font-medium">{fmt(f.y69_fac)}</span></div>
                                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-emerald-700">
                                  <span>{isTH ? 'เฉลี่ยรวม 2569' : '2569 Average'}</span>
                                  <span className="tabular-nums">{fmt(f.avg69)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="print:hidden flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 text-xs">
                              <span className="text-slate-600 tabular-nums">
                                {isTH ? 'เปรียบเทียบชุดเทียบได้' : 'Comparable Δ'}: {f.comparableCount} {isTH ? 'หลักสูตร' : 'programs'}
                                <span aria-hidden="true"> · </span>
                                {isTH ? 'Δ หลักสูตร' : 'Δ CUR'}: <span className={diffTextClass(f.diffCur)}>{fmtDiff(f.diffCur)}</span>
                                <span aria-hidden="true"> · </span>
                                {isTH ? 'Δ สิ่งสนับสนุน' : 'Δ FAC'}: <span className={diffTextClass(f.diffFac)}>{fmtDiff(f.diffFac)}</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedUnit(f.unit_code);
                                  setTableView('programs');
                                }}
                                className="px-3 py-1.5 bg-white hover:bg-blue-50 text-[#003399] border border-blue-200 rounded-lg font-semibold cursor-pointer transition-colors"
                              >
                                {isTH ? `ดูรายหลักสูตรของ ${f.unit_code} (${f.totalPrograms})` : `View ${f.unit_code} Programs (${f.totalPrograms})`}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-slate-900 text-xs sm:text-sm">
                  <td className="py-3 px-4">{isTH ? 'ค่าเฉลี่ยรวมทุกคณะ / หน่วยงาน' : 'University-Wide Average'}</td>
                  {facultyDimMode === 'compare' && (
                    <>
                      <td className="py-3 px-2.5 text-right tabular-nums">{facultyTotals.totalPrograms}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{facultyTotals.comparableCount}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.avg67)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums text-[#003399]">{fmt(facultyTotals.avg68)}</td>
                      <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(facultyTotals.diffAvg)}`}>{fmtDiff(facultyTotals.diffAvg)}</td>
                      <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(facultyTotals.diffCur)}`}>{fmtDiff(facultyTotals.diffCur)}</td>
                      <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(facultyTotals.diffFac)}`}>{fmtDiff(facultyTotals.diffFac)}</td>
                      <td className="py-3 px-3 text-right tabular-nums text-emerald-700">
                        {facultyTotals.avg69 !== null ? `${fmt(facultyTotals.avg69)} (${facultyTotals.n69})` : '—'}
                      </td>
                      <td></td>
                    </>
                  )}
                  {facultyDimMode === 'y2568' && (
                    <>
                      <td className="py-3 px-2.5 text-right tabular-nums">{facultyTotals.totalPrograms}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y68_cur)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y68_tl)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y68_svc)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y68_staff)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y68_fac)}</td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#003399]">{fmt(facultyTotals.avg68)}</td>
                      <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(facultyTotals.diffAvg)}`}>{fmtDiff(facultyTotals.diffAvg)}</td>
                      <td></td>
                    </>
                  )}
                  {facultyDimMode === 'y2567' && (
                    <>
                      <td className="py-3 px-2.5 text-right tabular-nums">{facultyTotals.totalPrograms}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y67_mgt)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y67_fac)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y67_art)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y67_id)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y67_foc)}</td>
                      <td className="py-3 px-3 text-right tabular-nums">{fmt(facultyTotals.avg67)}</td>
                      <td></td>
                    </>
                  )}
                  {facultyDimMode === 'y2569' && (
                    <>
                      <td className="py-3 px-2.5 text-right tabular-nums">{facultyTotals.n69}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y69_cur)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y69_tl)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y69_svc)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y69_staff)}</td>
                      <td className="py-3 px-2.5 text-right tabular-nums">{fmt(facultyTotals.y69_fac)}</td>
                      <td className="py-3 px-3 text-right tabular-nums text-emerald-700">{fmt(facultyTotals.avg69)}</td>
                      <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(facultyTotals.avg69 !== null && facultyTotals.avg68 !== null ? facultyTotals.avg69 - facultyTotals.avg68 : null)}`}>
                        {fmtDiff(facultyTotals.avg69 !== null && facultyTotals.avg68 !== null ? facultyTotals.avg69 - facultyTotals.avg68 : null)}
                      </td>
                      <td></td>
                    </>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* View 2: Program Detail Table */}
        {tableView === 'programs' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs font-semibold">
                  <th className="py-3 px-4 text-left">
                    <button type="button" onClick={() => handleSort('program_name')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                      <span>{isTH ? 'รหัส / หลักสูตร - สาขาวิชา' : 'Code / Program'}</span>
                      {renderSortIcon('program_name')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-left">
                    <button type="button" onClick={() => handleSort('unit_name_th')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                      <span>{isTH ? 'คณะ' : 'Unit'}</span>
                      {renderSortIcon('unit_name_th')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-left">
                    <button type="button" onClick={() => handleSort('level_th')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900">
                      <span>{isTH ? 'ระดับ' : 'Level'}</span>
                      {renderSortIcon('level_th')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button type="button" onClick={() => handleSort('AVG_2567')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 ml-auto">
                      <span>2567</span>
                      {renderSortIcon('AVG_2567')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button type="button" onClick={() => handleSort('AVG_2568')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 ml-auto">
                      <span>2568</span>
                      {renderSortIcon('AVG_2568')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button type="button" onClick={() => handleSort('diff_AVG')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 ml-auto">
                      <span>Δ รวม</span>
                      {renderSortIcon('diff_AVG')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button type="button" onClick={() => handleSort('diff_CUR')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 ml-auto">
                      <span>Δ หลักสูตร</span>
                      {renderSortIcon('diff_CUR')}
                    </button>
                  </th>
                  <th className="py-3 px-2.5 text-right">
                    <button type="button" onClick={() => handleSort('diff_FAC')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 ml-auto">
                      <span>Δ สนับสนุน</span>
                      {renderSortIcon('diff_FAC')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button type="button" onClick={() => handleSort('AVG_2569')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 ml-auto">
                      <span>2569</span>
                      {renderSortIcon('AVG_2569')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-center w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedRows.map((r) => {
                  const isExpanded = expandedRowId === r.program_id;
                  return (
                    <React.Fragment key={r.program_id}>
                      <tr
                        onClick={() => setExpandedRowId(isExpanded ? null : r.program_id)}
                        className={`hover:bg-blue-50/40 transition-colors cursor-pointer ${r.count_once === 0 ? 'bg-slate-50/50' : ''}`}
                      >
                        <td className="py-3 px-4 max-w-sm">
                          <div className="font-medium text-slate-900 leading-snug">{r.program_name}</div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 mt-0.5">
                            <span className="font-mono text-[11px]">{r.program_id}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                r.status === 'เทียบได้'
                                  ? 'text-slate-600'
                                  : r.status === 'มีเฉพาะปี 2568'
                                    ? 'text-[#003399]'
                                    : 'text-amber-700'
                              }
                            >
                              {r.status}
                            </span>
                            {r.count_once === 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-rose-700">{isTH ? 'ไม่นับซ้ำในภาพรวม' : 'excluded duplicate'}</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 text-xs whitespace-nowrap" title={r.unit_name_th}>
                          {shortUnitName(r.unit_name_th)}
                        </td>
                        <td className="py-3 px-2.5 text-slate-600 text-xs whitespace-nowrap">{r.level_th}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums text-slate-700">{fmt(r.AVG_2567)}</td>
                        <td className="py-3 px-2.5 text-right tabular-nums font-semibold text-[#003399]">{fmt(r.AVG_2568)}</td>
                        <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(r.diff_AVG)}`}>{fmtDiff(r.diff_AVG)}</td>
                        <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(r.diff_CUR)}`}>{fmtDiff(r.diff_CUR)}</td>
                        <td className={`py-3 px-2.5 text-right tabular-nums ${diffTextClass(r.diff_FAC)}`}>{fmtDiff(r.diff_FAC)}</td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {r.AVG_2569 !== null ? (
                            <span className="font-semibold text-emerald-700">
                              {fmt(r.AVG_2569)} <span className="text-[11px] font-normal text-slate-500">({r.n_2569})</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center text-slate-400">
                          {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={10} className="px-4 sm:px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                              <div className="space-y-1.5">
                                <div className="font-semibold text-slate-800 pb-1 border-b border-slate-200">
                                  {isTH ? 'คะแนนรายด้าน ปี 2567' : '2567 Dimensions'}
                                </div>
                                <div className="flex justify-between"><span>{isTH ? 'การบริหารจัดการหลักสูตร (MGT)' : 'Management (MGT)'}</span><span className="tabular-nums font-medium">{fmt(r.Y67_MGT)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'สิ่งสนับสนุนการเรียนการสอน (FAC)' : 'Facilities (FAC)'}</span><span className="tabular-nums font-medium">{fmt(r.Y67_FAC)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'ศิลปะและสร้างสรรค์ (ART)' : 'Arts (ART)'}</span><span className="tabular-nums font-medium">{fmt(r.Y67_ART)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'อัตลักษณ์ (ID)' : 'Identity (ID)'}</span><span className="tabular-nums font-medium">{fmt(r.Y67_ID)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? 'ความมุ่งเน้น (FOC)' : 'Focus (FOC)'}</span><span className="tabular-nums font-medium">{fmt(r.Y67_FOC)}</span></div>
                                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-slate-900">
                                  <span>{isTH ? 'เฉลี่ยรวม 2567' : '2567 Average'}</span>
                                  <span className="tabular-nums">{fmt(r.AVG_2567, 4)}</span>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="font-semibold text-[#003399] pb-1 border-b border-slate-200">
                                  {isTH ? 'คะแนนรายด้าน ปี 2568' : '2568 Dimensions'}
                                </div>
                                <div className="flex justify-between"><span>{isTH ? '1. ด้านหลักสูตร (CUR)' : '1. Curriculum (CUR)'}</span><span className="tabular-nums font-medium">{fmt(r.Y68_CUR, 4)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '2. การเรียนการสอน (TL)' : '2. Teaching & Learning (TL)'}</span><span className="tabular-nums font-medium">{fmt(r.Y68_TL, 4)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '3. ข้อร้องเรียนและบริการ (SVC)' : '3. Services (SVC)'}</span><span className="tabular-nums font-medium">{fmt(r.Y68_SVC, 4)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '4. บริหารอาจารย์ (STAFF)' : '4. Faculty Mgt (STAFF)'}</span><span className="tabular-nums font-medium">{fmt(r.Y68_STAFF, 4)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '5. สิ่งสนับสนุน (FAC)' : '5. Facilities (FAC)'}</span><span className="tabular-nums font-medium">{fmt(r.Y68_FAC, 4)}</span></div>
                                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-[#003399]">
                                  <span>{isTH ? 'เฉลี่ยรวม 2568' : '2568 Average'}</span>
                                  <span className="tabular-nums">{fmt(r.AVG_2568, 4)}</span>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="font-semibold text-emerald-700 pb-1 border-b border-slate-200">
                                  {isTH ? `คะแนนรายด้าน ปี 2569 (n = ${r.n_2569})` : `2569 Live Dimensions (n = ${r.n_2569})`}
                                </div>
                                <div className="flex justify-between"><span>{isTH ? '1. ด้านหลักสูตร' : '1. Curriculum'}</span><span className="tabular-nums font-medium">{fmt(r.Y69_CUR)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '2. การเรียนการสอน' : '2. Teaching & Learning'}</span><span className="tabular-nums font-medium">{fmt(r.Y69_TL)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '3. ข้อร้องเรียนและบริการ' : '3. Services'}</span><span className="tabular-nums font-medium">{fmt(r.Y69_SVC)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '4. บริหารอาจารย์' : '4. Faculty Mgt'}</span><span className="tabular-nums font-medium">{fmt(r.Y69_STAFF)}</span></div>
                                <div className="flex justify-between"><span>{isTH ? '5. สิ่งสนับสนุน' : '5. Facilities'}</span><span className="tabular-nums font-medium">{fmt(r.Y69_FAC)}</span></div>
                                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-emerald-700">
                                  <span>{isTH ? 'เฉลี่ยรวม 2569' : '2569 Average'}</span>
                                  <span className="tabular-nums">{fmt(r.AVG_2569)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-200 text-xs text-slate-600 space-y-1">
                              <div>
                                <span className="font-semibold text-slate-700">{isTH ? 'ชื่อในไฟล์ปี 2567:' : '2567 Source Name:'}</span>{' '}
                                {r.name_2567 || '—'}
                                <span aria-hidden="true"> · </span>
                                <span className="font-semibold text-slate-700">{isTH ? 'ชื่อในไฟล์ปี 2568:' : '2568 Source Name:'}</span>{' '}
                                {r.name_2568 || '—'}
                                <span aria-hidden="true"> · </span>
                                <span className="font-semibold text-slate-700">{isTH ? 'แถวต้นฉบับ:' : 'CSV Row:'}</span>{' '}
                                <span className="tabular-nums">{r.src_row}</span>
                              </div>
                              {r.note && (
                                <div className="text-amber-800">
                                  <span className="font-semibold">{isTH ? 'หมายเหตุ:' : 'Note:'}</span> {r.note}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {sortedRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-xs text-slate-500">
                      {isTH ? 'ไม่พบหลักสูตรที่ตรงกับเงื่อนไขการค้นหา' : 'No programs match your filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Methodology & Transparency Footnote */}
      <div className="text-xs text-slate-500 leading-relaxed space-y-1 px-1">
        <p>
          <strong className="text-slate-700">{isTH ? 'หมายเหตุการจัดทำรายงาน:' : 'Methodology Note:'}</strong>{' '}
          {isTH
            ? 'ข้อมูลปี 2567 และ 2568 นำเข้าจากไฟล์ faculty_survey_programs_f306f736.csv (ทั้งหมด 76 แถว โดยแยกเป็นหลักสูตรไม่ซ้ำ 66 รายการ และรายการซ้ำในบัณฑิตวิทยาลัย 10 รายการที่มีค่า count_once = 0 ซึ่งกันออกจากการคำนวณภาพรวมเพื่อป้องกันการนับซ้ำ)'
            : '2567 and 2568 baselines come directly from faculty_survey_programs_f306f736.csv (76 total rows: 66 unique programs and 10 Graduate School cross-listed duplicates excluded by default via count_once = 1).'}
        </p>
        <p>
          {isTH
            ? 'ข้อมูลปี 2569 จะดึงจากคำตอบแบบสอบถามจริงในฐานข้อมูลโดยอัตโนมัติ (ด้านที่ 1–5) และจับคู่กับชื่อสาขาวิชาในตารางเปรียบเทียบ กรณีมีรายการที่ยังไม่สามารถจับคู่ได้จะยังคงถูกรวมอยู่ในค่าเฉลี่ยรวมปี 2569 เมื่อไม่ได้กรองรายคณะ'
            : '2569 metrics aggregate live Firestore survey responses across sections 1–5 and automatically match them to the CSV program table.'}
        </p>
      </div>
    </div>
  );
}
