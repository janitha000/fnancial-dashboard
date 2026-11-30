"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWealth, WealthRecord, WealthMonth, sortWealthMonths } from "@/context/WealthContext";
import { TargetVsActualChart, parseToCalendarYearMonth } from "@/components/wealth/TargetVsActualChart";
import { PieChart, Pie, Cell, LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from "recharts";
import { Trash2, TrendingUp, TrendingDown, PieChart as PieIcon, Table as TableIcon, ChevronLeft, ChevronRight, LineChart as LineChartIcon, Sparkles, Pencil, Check, X, Award, Flame, Activity, ArrowUpRight, ArrowDownRight, DollarSign, BarChart3, Split } from "lucide-react";

const COLORS = ["#38bdf8", "#22c55e", "#eab308", "#94a3b8", "#ef4444", "#64748b", "#38bdf8", "#22c55e"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NDB_SUB_CATEGORIES = ["LKR", "USD"] as const;
const YEARS = [
  "2024", "2025", "2026", "2027", "2028", "2029", "2030",
  "2024/2025", "2025/2026", "2026/2027", "2027/2028", "2028/2029", "2029/2030", "2030/2031"
];

const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
  if (percent < 0.05) return null;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * Math.PI / 180);
  const y = cy + radius * Math.sin(-midAngle * Math.PI / 180);
  return (
    <text x={x} y={y} fill="#f1f5f9" textAnchor="middle" dominantBaseline="central" fontSize="12px" fontWeight="bold" fontFamily="'IBM Plex Mono', monospace">
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

const renderGainLossDot = (props: any) => {
  const { cx, cy, payload } = props;
  const isGain = payload["Gain/Loss"] >= 0;
  return (
    <circle cx={cx} cy={cy} r={4} stroke="#14171c" strokeWidth={1.5} fill={isGain ? '#22c55e' : '#ef4444'} />
  );
};



export default function WealthPage() {
  const { wealthMonths, addMonthData, deleteMonthData, isLoaded } = useWealth();

  const [showUploader, setShowUploader] = useState(false);
  const [uploadYear, setUploadYear] = useState<string>("2025/2026");
  const [uploadMonth, setUploadMonth] = useState<string>("Apr");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [manualType, setManualType] = useState<string>("NDB");
  const [manualSubCategory, setManualSubCategory] = useState<string>("LKR");
  const [manualAmount, setManualAmount] = useState<string>("");

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState<string>("");
  const [editNdbLkr, setEditNdbLkr] = useState<string>("");
  const [editNdbUsd, setEditNdbUsd] = useState<string>("");
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<string>("month");
  
  const sortedMonths = [...wealthMonths].sort(sortWealthMonths);
  const latestMonthRecord = sortedMonths.length > 0 ? sortedMonths[sortedMonths.length - 1] : null;

  const [viewMonthId, setViewMonthId] = useState<string>(latestMonthRecord?.id || "");
  const [viewYear, setViewYear] = useState<string>(latestMonthRecord?.year || "2025/2026");

  React.useEffect(() => {
    if (latestMonthRecord && !viewMonthId) {
      setViewMonthId(latestMonthRecord.id);
      setViewYear(latestMonthRecord.year);
    }
  }, [latestMonthRecord, viewMonthId]);

  React.useEffect(() => {
    setEditingKey(null);
  }, [viewMonthId]);

  const handleManualAdd = async () => {
    if (!manualAmount || isNaN(parseFloat(manualAmount))) {
      setUploadError("Please enter a valid amount.");
      return;
    }

    const amount = parseFloat(manualAmount);
    const subCategory = manualType === "NDB" ? manualSubCategory : "";
    const newRecord: WealthRecord = {
      category: manualType,
      subCategory,
      amount: amount
    };

    // Find existing records for this month to append/update
    const monthId = `${uploadYear}-${uploadMonth}`;
    const existingMonth = wealthMonths.find(m => m.id === monthId);
    
    let updatedRecords: WealthRecord[] = [];
    if (existingMonth) {
      // Drop legacy flat record when transitioning a category to sub-categories
      const baseRecords = subCategory
        ? existingMonth.records.filter(r => !(r.category === manualType && r.subCategory === ""))
        : existingMonth.records;
      const existingIdx = baseRecords.findIndex(
        r => r.category === manualType && r.subCategory === subCategory
      );
      if (existingIdx >= 0) {
        updatedRecords = [...baseRecords];
        updatedRecords[existingIdx] = newRecord;
      } else {
        updatedRecords = [...baseRecords, newRecord];
      }
    } else {
      updatedRecords = [newRecord];
    }

    try {
      await addMonthData(uploadYear, uploadMonth, updatedRecords);
      setManualAmount("");
      setUploadError(null);
      setViewMonthId(monthId);
      setViewYear(uploadYear);
      // Optional: keep uploader open or close it?
      // setShowUploader(false); 
    } catch (err) {
      setUploadError("Failed to save wealth data.");
    }
  };


  const getEffectiveRecords = (records: WealthRecord[]) => {
    const categoriesWithSub = new Set<string>();
    records.forEach(r => { if (r.subCategory !== "") categoriesWithSub.add(r.category); });
    return records.filter(r => {
      if (categoriesWithSub.has(r.category)) return r.subCategory !== ""; 
      return true;
    });
  };

  const getMonthTotal = (monthRecord: WealthMonth | undefined) => {
    if (!monthRecord) return 0;
    return getEffectiveRecords(monthRecord.records).reduce((sum, r) => sum + r.amount, 0);
  };

  // --- MONTH VIEW LOGIC ---
  const activeMonthRecord = wealthMonths.find(m => m.id === viewMonthId);
  const activeMonthTotal = getMonthTotal(activeMonthRecord);
  const activeMonthIndex = sortedMonths.findIndex(m => m.id === viewMonthId);
  const prevMonthRecord = activeMonthIndex > 0 ? sortedMonths[activeMonthIndex - 1] : undefined;
  const monthVariance = activeMonthIndex > 0 ? activeMonthTotal - getMonthTotal(prevMonthRecord) : 0;

  const startEditCategory = (
    category: string,
    currentVal: number,
    subRows: { subCategory: string; current: number }[]
  ) => {
    if (category === "NDB") {
      setEditingKey("NDB");
      const lkrSub = subRows.find(s => s.subCategory === "LKR");
      const usdSub = subRows.find(s => s.subCategory === "USD");
      setEditNdbLkr(lkrSub ? String(lkrSub.current) : "");
      setEditNdbUsd(usdSub ? String(usdSub.current) : "");
    } else {
      setEditingKey(category);
      setEditAmount(String(currentVal));
    }
  };

  const startEditSubCategory = (category: string, subCategory: string, currentVal: number) => {
    setEditingKey(`${category}::${subCategory}`);
    setEditAmount(String(currentVal));
  };

  const handleSaveCategoryEdit = async (category: string) => {
    if (!activeMonthRecord) return;
    setIsSavingEdit(true);
    try {
      let updatedRecords: WealthRecord[];
      if (category === "NDB") {
        const lkrVal = editNdbLkr.trim() === "" ? null : parseFloat(editNdbLkr);
        const usdVal = editNdbUsd.trim() === "" ? null : parseFloat(editNdbUsd);
        if ((lkrVal !== null && isNaN(lkrVal)) || (usdVal !== null && isNaN(usdVal))) return;
        if (lkrVal === null && usdVal === null) return;

        updatedRecords = activeMonthRecord.records.filter(r => r.category !== "NDB");
        if (lkrVal !== null) {
          updatedRecords.push({ category: "NDB", subCategory: "LKR", amount: lkrVal });
        }
        if (usdVal !== null) {
          updatedRecords.push({ category: "NDB", subCategory: "USD", amount: usdVal });
        }
      } else {
        const val = parseFloat(editAmount);
        if (isNaN(val)) return;
        const existingIdx = activeMonthRecord.records.findIndex(
          r => r.category === category && r.subCategory === ""
        );
        if (existingIdx >= 0) {
          updatedRecords = [...activeMonthRecord.records];
          updatedRecords[existingIdx] = { category, subCategory: "", amount: val };
        } else {
          updatedRecords = [...activeMonthRecord.records, { category, subCategory: "", amount: val }];
        }
      }
      await addMonthData(activeMonthRecord.year, activeMonthRecord.month, updatedRecords);
      setEditingKey(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSaveSubCategoryEdit = async (category: string, subCategory: string) => {
    if (!activeMonthRecord) return;
    const val = parseFloat(editAmount);
    if (isNaN(val)) return;
    setIsSavingEdit(true);
    try {
      const baseRecords = activeMonthRecord.records.filter(
        r => !(r.category === category && r.subCategory === "")
      );
      const existingIdx = baseRecords.findIndex(
        r => r.category === category && r.subCategory === subCategory
      );
      let updatedRecords: WealthRecord[];
      if (existingIdx >= 0) {
        updatedRecords = [...baseRecords];
        updatedRecords[existingIdx] = { category, subCategory, amount: val };
      } else {
        updatedRecords = [...baseRecords, { category, subCategory, amount: val }];
      }
      await addMonthData(activeMonthRecord.year, activeMonthRecord.month, updatedRecords);
      setEditingKey(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteRecord = async (category: string, subCategory?: string) => {
    if (!activeMonthRecord) return;
    setIsSavingEdit(true);
    try {
      const updatedRecords = activeMonthRecord.records.filter(r =>
        subCategory !== undefined
          ? !(r.category === category && r.subCategory === subCategory)
          : r.category !== category
      );
      await addMonthData(activeMonthRecord.year, activeMonthRecord.month, updatedRecords);
      setEditingKey(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const monthPieData = useMemo(() => {
    if (!activeMonthRecord) return [];
    const effective = getEffectiveRecords(activeMonthRecord.records);
    const grouped: Record<string, number> = {};
    effective.forEach(r => { grouped[r.category] = (grouped[r.category] || 0) + r.amount; });
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [activeMonthRecord]);

  const monthTableData = useMemo(() => {
    if (!activeMonthRecord) return [];
    const currentEffective = getEffectiveRecords(activeMonthRecord.records);
    const prevEffective = prevMonthRecord ? getEffectiveRecords(prevMonthRecord.records) : [];

    const currentGrouped: Record<string, number> = {};
    const currentSubGrouped: Record<string, Record<string, number>> = {};
    currentEffective.forEach(r => {
      currentGrouped[r.category] = (currentGrouped[r.category] || 0) + r.amount;
      if (r.subCategory) {
        if (!currentSubGrouped[r.category]) currentSubGrouped[r.category] = {};
        currentSubGrouped[r.category][r.subCategory] = (currentSubGrouped[r.category][r.subCategory] || 0) + r.amount;
      }
    });

    const prevGrouped: Record<string, number> = {};
    const prevSubGrouped: Record<string, Record<string, number>> = {};
    prevEffective.forEach(r => {
      prevGrouped[r.category] = (prevGrouped[r.category] || 0) + r.amount;
      if (r.subCategory) {
        if (!prevSubGrouped[r.category]) prevSubGrouped[r.category] = {};
        prevSubGrouped[r.category][r.subCategory] = (prevSubGrouped[r.category][r.subCategory] || 0) + r.amount;
      }
    });

    const allCategories = Array.from(new Set([...Object.keys(currentGrouped), ...Object.keys(prevGrouped)]));
    return allCategories.map(cat => {
      const currentVal = currentGrouped[cat] || 0;
      const prevVal = prevGrouped[cat] || 0;
      const variance = currentVal - prevVal;

      const subNames = Array.from(new Set([
        ...Object.keys(currentSubGrouped[cat] || {}),
        ...Object.keys(prevSubGrouped[cat] || {})
      ]));
      const subRows = subNames.map(sub => {
        const subCur = currentSubGrouped[cat]?.[sub] || 0;
        const subPrev = prevSubGrouped[cat]?.[sub] || 0;
        const subVar = subCur - subPrev;
        return {
          subCategory: sub,
          current: subCur,
          previous: subPrev,
          variance: subVar,
          percentChange: subPrev > 0 ? (subVar / subPrev) * 100 : 0
        };
      }).sort((a, b) => b.current - a.current);

      return {
        category: cat, current: currentVal, previous: prevVal, variance,
        percentChange: prevVal > 0 ? (variance / prevVal) * 100 : 0,
        subRows
      };
    }).sort((a,b) => b.current - a.current);
  }, [activeMonthRecord, prevMonthRecord]);

  const prevMonthTotal = getMonthTotal(prevMonthRecord);
  const monthVariancePct = activeMonthIndex > 0 && prevMonthTotal > 0 ? (monthVariance / prevMonthTotal) * 100 : null;

  const monthMovers = useMemo(() => {
    if (activeMonthIndex <= 0 || monthTableData.length === 0) return { topGainer: null, biggestDrag: null };
    const gainers = monthTableData.filter(r => r.variance > 0).sort((a, b) => b.variance - a.variance);
    const drags = monthTableData.filter(r => r.variance < 0).sort((a, b) => a.variance - b.variance);
    return {
      topGainer: gainers[0] || null,
      biggestDrag: drags[0] || null,
    };
  }, [activeMonthIndex, monthTableData]);

  const monthNdbMix = useMemo(() => {
    const ndbRow = monthTableData.find(r => r.category === "NDB");
    if (!ndbRow) return null;
    const lkr = ndbRow.subRows.find(s => s.subCategory === "LKR")?.current || 0;
    const usd = ndbRow.subRows.find(s => s.subCategory === "USD")?.current || 0;
    const hasSplit = ndbRow.subRows.length > 0;
    const ndbTotal = ndbRow.current;
    return {
      total: ndbTotal,
      lkr,
      usd,
      hasSplit,
      lkrPct: ndbTotal > 0 ? (lkr / ndbTotal) * 100 : 0,
      usdPct: ndbTotal > 0 ? (usd / ndbTotal) * 100 : 0,
      usdOfWealthPct: activeMonthTotal > 0 ? (usd / activeMonthTotal) * 100 : 0,
    };
  }, [monthTableData, activeMonthTotal]);

  const monthTrailing3Avg = useMemo(() => {
    if (activeMonthIndex <= 0) return null;
    const startIdx = Math.max(1, activeMonthIndex - 2);
    const deltas: number[] = [];
    for (let i = startIdx; i <= activeMonthIndex; i++) {
      deltas.push(getMonthTotal(sortedMonths[i]) - getMonthTotal(sortedMonths[i - 1]));
    }
    if (deltas.length === 0) return null;
    const avg = deltas.reduce((s, d) => s + d, 0) / deltas.length;
    return { avg, count: deltas.length };
  }, [activeMonthIndex, sortedMonths]);


  // --- FY VIEW LOGIC ---
  const fyMonths = sortedMonths.filter(m => m.year === viewYear);
  const latestFyMonth = fyMonths.length > 0 ? fyMonths[fyMonths.length - 1] : undefined;
  const fyTotal = getMonthTotal(latestFyMonth);

  let prevFyTotal = 0;
  let prevFyLatest: WealthMonth | undefined;
  let prevYearParts = viewYear.split('/');
  
  if (prevYearParts.length === 2) {
    const prevYStr = `${parseInt(prevYearParts[0]) - 1}/${parseInt(prevYearParts[1]) - 1}`;
    const prevMs = sortedMonths.filter(m => m.year === prevYStr);
    prevFyLatest = prevMs.length > 0 ? prevMs[prevMs.length - 1] : undefined;
    prevFyTotal = getMonthTotal(prevFyLatest);
  } else {
    const prevMs = sortedMonths.filter(m => m.year === (parseInt(viewYear) - 1).toString());
    prevFyLatest = prevMs.length > 0 ? prevMs[prevMs.length - 1] : undefined;
    prevFyTotal = getMonthTotal(prevFyLatest);
  }
  
  const fyVariance = (prevFyTotal > 0 && fyTotal > 0) ? fyTotal - prevFyTotal : 0;
  const fyVariancePct = prevFyTotal > 0 && fyTotal > 0 ? (fyVariance / prevFyTotal) * 100 : null;

  const fyTrendData = useMemo(() => fyMonths.map(m => ({ month: m.month, "Total Assets": getMonthTotal(m) })), [fyMonths]);
  
  const fyGainLossData = useMemo(() => fyMonths.map(m => {
    const glIdx = sortedMonths.findIndex(sm => sm.id === m.id);
    const pTotal = glIdx > 0 ? getMonthTotal(sortedMonths[glIdx - 1]) : getMonthTotal(m);
    return { month: m.month, "Gain/Loss": getMonthTotal(m) - pTotal, hasPrior: glIdx > 0 };
  }), [fyMonths, sortedMonths]);

  const fyStats = useMemo(() => {
    const valid = fyGainLossData.filter(d => d.hasPrior);
    if (valid.length === 0) return null;
    const sum = valid.reduce((acc, d) => acc + d["Gain/Loss"], 0);
    const avg = sum / valid.length;
    const positiveCount = valid.filter(d => d["Gain/Loss"] > 0).length;
    const sortedByGain = [...valid].sort((a, b) => b["Gain/Loss"] - a["Gain/Loss"]);
    return {
      avg,
      positiveCount,
      totalCount: valid.length,
      best: sortedByGain[0],
      worst: sortedByGain[sortedByGain.length - 1],
    };
  }, [fyGainLossData]);

  const fyCategories = useMemo(() => {
    const cats = new Set<string>();
    fyMonths.forEach(m => getEffectiveRecords(m.records).forEach(r => cats.add(r.category)));
    return Array.from(cats);
  }, [fyMonths]);

  const fyStackedAreaData = useMemo(() => {
    return fyMonths.map(m => {
      const dataPoint: any = { month: m.month };
      const effective = getEffectiveRecords(m.records);
      const grouped: Record<string, number> = {};
      effective.forEach(r => { grouped[r.category] = (grouped[r.category] || 0) + r.amount; });
      fyCategories.forEach(cat => { dataPoint[cat] = grouped[cat] || 0; });
      return dataPoint;
    });
  }, [fyMonths, fyCategories]);

  const getCategoryTrend = (category: string) => fyMonths.map(m => {
    const sum = getEffectiveRecords(m.records).filter(r => r.category === category).reduce((acc, r) => acc + r.amount, 0);
    return { month: m.month, [category]: sum };
  });

  const fyEndingTableData = useMemo(() => {
    if (!latestFyMonth) return [];
    const currentGrouped: Record<string, number> = {};
    const currentSubGrouped: Record<string, Record<string, number>> = {};
    getEffectiveRecords(latestFyMonth.records).forEach(r => {
      currentGrouped[r.category] = (currentGrouped[r.category] || 0) + r.amount;
      if (r.subCategory) {
        if (!currentSubGrouped[r.category]) currentSubGrouped[r.category] = {};
        currentSubGrouped[r.category][r.subCategory] = (currentSubGrouped[r.category][r.subCategory] || 0) + r.amount;
      }
    });
    
    const prevGrouped: Record<string, number> = {};
    const prevSubGrouped: Record<string, Record<string, number>> = {};
    if (prevFyLatest) {
      getEffectiveRecords(prevFyLatest.records).forEach(r => {
        prevGrouped[r.category] = (prevGrouped[r.category] || 0) + r.amount;
        if (r.subCategory) {
          if (!prevSubGrouped[r.category]) prevSubGrouped[r.category] = {};
          prevSubGrouped[r.category][r.subCategory] = (prevSubGrouped[r.category][r.subCategory] || 0) + r.amount;
        }
      });
    }

    const allCategories = Array.from(new Set([...Object.keys(currentGrouped), ...Object.keys(prevGrouped)]));
    const total = getMonthTotal(latestFyMonth);
    
    return allCategories.map(cat => {
      const c = currentGrouped[cat] || 0;
      const p = prevGrouped[cat] || 0;

      const subNames = Array.from(new Set([
        ...Object.keys(currentSubGrouped[cat] || {}),
        ...Object.keys(prevSubGrouped[cat] || {})
      ]));
      const subRows = subNames.map(sub => {
        const subC = currentSubGrouped[cat]?.[sub] || 0;
        const subP = prevSubGrouped[cat]?.[sub] || 0;
        return {
          subCategory: sub,
          amount: subC,
          previous: subP,
          variance: subC - subP,
          percentChange: subP > 0 ? ((subC - subP) / subP) * 100 : 0,
          percentage: total > 0 ? (subC / total) * 100 : 0
        };
      }).sort((a, b) => b.amount - a.amount);

      return { category: cat, amount: c, previous: p, variance: c - p, percentChange: p > 0 ? ((c - p) / p) * 100 : 0, percentage: total > 0 ? (c / total) * 100 : 0, subRows };
    }).sort((a,b) => b.amount - a.amount);
  }, [latestFyMonth, prevFyLatest]);

  // --- FULL VIEW LOGIC ---
  const fullTrendData = useMemo(() => sortedMonths.map(m => ({ month: `${m.month} ${m.year}`, "Total Assets": getMonthTotal(m) })), [sortedMonths]);
  
  const fullGainLossData = useMemo(() => sortedMonths.map(m => {
    const glIdx = sortedMonths.findIndex(sm => sm.id === m.id);
    const pTotal = glIdx > 0 ? getMonthTotal(sortedMonths[glIdx - 1]) : getMonthTotal(m);
    return { month: `${m.month} ${m.year}`, "Gain/Loss": getMonthTotal(m) - pTotal };
  }), [sortedMonths]);

  const fullCategories = useMemo(() => {
    const cats = new Set<string>();
    sortedMonths.forEach(m => getEffectiveRecords(m.records).forEach(r => cats.add(r.category)));
    return Array.from(cats);
  }, [sortedMonths]);

  const fullStackedAreaData = useMemo(() => {
    return sortedMonths.map(m => {
      const dataPoint: any = { month: `${m.month} ${m.year}` };
      const effective = getEffectiveRecords(m.records);
      const grouped: Record<string, number> = {};
      effective.forEach(r => { grouped[r.category] = (grouped[r.category] || 0) + r.amount; });
      fullCategories.forEach(cat => { dataPoint[cat] = grouped[cat] || 0; });
      return dataPoint;
    });
  }, [sortedMonths, fullCategories]);

  const fullStats = useMemo(() => {
    if (sortedMonths.length === 0) return null;
    const totals = sortedMonths.map(m => ({
      label: `${m.month} ${m.year}`,
      total: getMonthTotal(m),
      month: m,
    }));
    const first = totals[0];
    const latest = totals[totals.length - 1];
    const allTimeGrowth = latest.total - first.total;
    const allTimeGrowthPct = first.total > 0 ? (allTimeGrowth / first.total) * 100 : 0;

    let cagr: number | null = null;
    if (sortedMonths.length >= 2 && first.total > 0 && latest.total > 0) {
      const firstCal = parseToCalendarYearMonth(first.month.year, first.month.month);
      const lastCal = parseToCalendarYearMonth(latest.month.year, latest.month.month);
      const monthsElapsed = (lastCal.year - firstCal.year) * 12 + (lastCal.month - firstCal.month);
      if (monthsElapsed >= 1) {
        cagr = (Math.pow(latest.total / first.total, 12 / monthsElapsed) - 1) * 100;
      }
    }

    const ath = totals.reduce((best, cur) => (cur.total > best.total ? cur : best), totals[0]);
    const drawdown = latest.total - ath.total;
    const drawdownPct = ath.total > 0 ? (drawdown / ath.total) * 100 : 0;
    const isAtAth = latest.total >= ath.total;

    const deltas = fullGainLossData.slice(1);
    const avgMonthlyGain = deltas.length > 0
      ? deltas.reduce((s, d) => s + d["Gain/Loss"], 0) / deltas.length
      : 0;
    const recent6 = deltas.slice(-6);
    const trailing6MoAvg = recent6.length > 0
      ? recent6.reduce((s, d) => s + d["Gain/Loss"], 0) / recent6.length
      : 0;

    const positiveMonths = deltas.filter(d => d["Gain/Loss"] > 0).length;
    const winRate = deltas.length > 0 ? (positiveMonths / deltas.length) * 100 : 0;

    const sortedDeltas = [...deltas].sort((a, b) => b["Gain/Loss"] - a["Gain/Loss"]);
    const bestMonth = sortedDeltas[0] || null;
    const worstMonth = sortedDeltas[sortedDeltas.length - 1] || null;

    let currentStreak = 0;
    let currentStreakType: "gain" | "loss" | "flat" = "flat";
    if (deltas.length > 0) {
      const lastVal = deltas[deltas.length - 1]["Gain/Loss"];
      currentStreakType = lastVal > 0 ? "gain" : lastVal < 0 ? "loss" : "flat";
      if (currentStreakType !== "flat") {
        for (let i = deltas.length - 1; i >= 0; i--) {
          const v = deltas[i]["Gain/Loss"];
          if ((currentStreakType === "gain" && v > 0) || (currentStreakType === "loss" && v < 0)) {
            currentStreak++;
          } else {
            break;
          }
        }
      }
    }

    let longestPositiveStreak = 0;
    let run = 0;
    deltas.forEach(d => {
      if (d["Gain/Loss"] > 0) {
        run++;
        if (run > longestPositiveStreak) longestPositiveStreak = run;
      } else {
        run = 0;
      }
    });

    const latestEffective = getEffectiveRecords(latest.month.records);
    const ndbRecords = latestEffective.filter(r => r.category === "NDB");
    const ndbTotal = ndbRecords.reduce((s, r) => s + r.amount, 0);
    const ndbLkr = ndbRecords.filter(r => r.subCategory === "LKR").reduce((s, r) => s + r.amount, 0);
    const ndbUsd = ndbRecords.filter(r => r.subCategory === "USD").reduce((s, r) => s + r.amount, 0);
    const hasNdbSplit = ndbRecords.some(r => r.subCategory !== "");

    return {
      firstLabel: first.label,
      latestLabel: latest.label,
      latestTotal: latest.total,
      allTimeGrowth,
      allTimeGrowthPct,
      cagr,
      athValue: ath.total,
      athMonth: ath.label,
      drawdown,
      drawdownPct,
      isAtAth,
      avgMonthlyGain,
      trailing6MoAvg,
      recent6Count: recent6.length,
      positiveMonths,
      totalDeltaMonths: deltas.length,
      winRate,
      bestMonth,
      worstMonth,
      currentStreak,
      currentStreakType,
      longestPositiveStreak,
      latestNdb: {
        total: ndbTotal,
        lkr: ndbLkr,
        usd: ndbUsd,
        hasSplit: hasNdbSplit,
        lkrPct: ndbTotal > 0 ? (ndbLkr / ndbTotal) * 100 : 0,
        usdPct: ndbTotal > 0 ? (ndbUsd / ndbTotal) * 100 : 0,
        usdOfWealthPct: latest.total > 0 ? (ndbUsd / latest.total) * 100 : 0,
      },
    };
  }, [sortedMonths, fullGainLossData]);

  if (!isLoaded) return <div className="flex h-[60vh] flex-col items-center justify-center space-y-4"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;

  return (
    <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500 pb-12">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white to-white/60">Wealth Portfolio</h1>
          <p className="text-muted-foreground mt-1 text-lg">Manage and analyze your multi-category wealth growth over time.</p>
        </div>
        <Button onClick={() => setShowUploader(!showUploader)} size="lg" className="bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20">
          <Sparkles className="w-5 h-5 mr-2" /> {showUploader ? "Hide Form" : "Add Wealth Entry"}
        </Button>
      </div>

      {showUploader && (
        <Card className="border-white/10 bg-white/5 backdrop-blur-xl shadow-2xl relative animate-in slide-in-from-top-4 fade-in duration-300">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-bold">Manual Entry</CardTitle>
            <CardDescription>Add or update a wealth record for a specific month.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className={`grid grid-cols-1 ${manualType === "NDB" ? "md:grid-cols-5" : "md:grid-cols-4"} gap-4 mb-6 bg-background/20 p-4 rounded-xl border border-white/5`}>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground ml-1">Year</label>
                <Select value={uploadYear} onValueChange={(val) => { if(val) setUploadYear(val); }}>
                  <SelectTrigger className="w-full bg-background/50 border-white/10"><SelectValue /></SelectTrigger>
                  <SelectContent>{YEARS.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground ml-1">Month</label>
                <Select value={uploadMonth} onValueChange={(val) => { if(val) setUploadMonth(val); }}>
                  <SelectTrigger className="w-full bg-background/50 border-white/10"><SelectValue /></SelectTrigger>
                  <SelectContent>{MONTHS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground ml-1">Type</label>
                <Select value={manualType} onValueChange={(val) => { if(val) setManualType(val); }}>
                  <SelectTrigger className="w-full bg-background/50 border-white/10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["NDB", "CAL UT", "Stock Market", "Treasury Bills", "NDB Wealth", "Commercial Bank"].map(t => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {manualType === "NDB" && (
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground ml-1">Section</label>
                  <Select value={manualSubCategory} onValueChange={(val) => { if(val) setManualSubCategory(val); }}>
                    <SelectTrigger className="w-full bg-background/50 border-white/10"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {NDB_SUB_CATEGORIES.map(sub => (
                        <SelectItem key={sub} value={sub}>{sub}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground ml-1">Amount (LKR)</label>
                <div className="flex gap-2">
                  <Input 
                    type="number" 
                    placeholder="0.00" 
                    value={manualAmount} 
                    onChange={(e) => setManualAmount(e.target.value)}
                    className="bg-background/50 border-white/10 h-10"
                  />
                  <Button onClick={handleManualAdd} className="bg-primary text-primary-foreground font-bold px-6 h-10">Add</Button>
                </div>
              </div>
            </div>
            {uploadError && <p className="text-destructive mt-2 font-medium text-sm bg-destructive/10 p-3 rounded-md">{uploadError}</p>}
          </CardContent>
        </Card>
      )}

      {wealthMonths.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed border-white/20 bg-white/5 rounded-2xl">
          <PieIcon className="w-16 h-16 text-muted-foreground/50 mb-4" />
          <h3 className="text-xl font-bold">No Wealth Data Uploaded</h3>
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full max-w-lg grid-cols-3 bg-background/50 border-white/10 p-1 rounded-xl glass-panel">
            <TabsTrigger value="month" className="rounded-lg data-[state=active]:bg-primary">Month View</TabsTrigger>
            <TabsTrigger value="year" className="rounded-lg data-[state=active]:bg-primary">FY View</TabsTrigger>
            <TabsTrigger value="full" className="rounded-lg data-[state=active]:bg-primary">Full View</TabsTrigger>
          </TabsList>

          <TabsContent value="month" className="mt-6 space-y-6">
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => { const idx = sortedMonths.findIndex(m => m.id === viewMonthId); if (idx > 0) setViewMonthId(sortedMonths[idx - 1].id); }} disabled={sortedMonths.findIndex(m => m.id === viewMonthId) <= 0} size="icon" className="h-12 w-12 bg-background/40 hover:bg-white/10 border-white/10"><ChevronLeft/></Button>
              <Select value={viewMonthId} onValueChange={(val) => { if(val) setViewMonthId(val); }}>
                <SelectTrigger className="w-[180px] text-lg font-bold bg-background/40 border-white/10 h-12 rounded-xl justify-center"><SelectValue /></SelectTrigger>
                <SelectContent>{sortedMonths.map(m => <SelectItem key={m.id} value={m.id}>{m.month} {m.year}</SelectItem>)}</SelectContent>
              </Select>
              <Button variant="outline" onClick={() => { const idx = sortedMonths.findIndex(m => m.id === viewMonthId); if (idx >= 0 && idx < sortedMonths.length - 1) setViewMonthId(sortedMonths[idx + 1].id); }} disabled={sortedMonths.findIndex(m => m.id === viewMonthId) >= sortedMonths.length - 1 || sortedMonths.findIndex(m => m.id === viewMonthId) === -1} size="icon" className="h-12 w-12 bg-background/40 hover:bg-white/10 border-white/10 mr-2"><ChevronRight/></Button>
              <Button variant="destructive" size="icon" className="h-12 w-12 bg-destructive/80" onClick={() => deleteMonthData(viewMonthId)}><Trash2/></Button>
            </div>

            {activeMonthRecord ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                <Card className="bg-gradient-to-br from-blue-900/40 to-background border-blue-500/20 shadow-xl">
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-blue-200">Total Month Wealth</CardTitle></CardHeader>
                  <CardContent><div className="text-4xl font-black text-white">{activeMonthTotal.toLocaleString()} <span className="text-lg text-blue-300 font-medium">LKR</span></div></CardContent>
                </Card>

                <Card className="bg-white/5 border-white/10">
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Variance (vs Prev Month)</CardTitle></CardHeader>
                  <CardContent>
                    {activeMonthIndex > 0 ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <div className={`text-3xl font-bold ${monthVariance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{monthVariance > 0 ? '+' : ''}{monthVariance.toLocaleString()} <span className="text-base text-muted-foreground mr-2 font-medium">LKR</span></div>
                          {monthVariance >= 0 ? <TrendingUp className="w-7 h-7 text-emerald-400 shrink-0" /> : <TrendingDown className="w-7 h-7 text-red-400 shrink-0" />}
                        </div>
                        {monthVariancePct !== null && (
                          <div className={`text-xs font-semibold ${monthVariancePct >= 0 ? 'text-emerald-400/80' : 'text-red-400/80'}`}>
                            {monthVariancePct >= 0 ? '+' : ''}{monthVariancePct.toFixed(2)}% MoM
                          </div>
                        )}
                      </div>
                    ) : (<div className="text-xl font-medium text-muted-foreground mt-2">No Prev Month data</div>)}
                  </CardContent>
                </Card>

                {/* SURPRISE CARD: DOMINANT ASSET */}
                <Card className="bg-gradient-to-br from-amber-900/20 to-background border-amber-500/20 shadow-xl shadow-amber-900/5">
                  <CardHeader className="pb-1">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-amber-200/60">Dominant Asset</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {monthPieData.length > 0 ? (
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-2xl font-black text-white">{monthPieData[0].name}</div>
                          <div className="text-sm text-amber-400/80 font-bold mt-0.5">
                            {((monthPieData[0].value / activeMonthTotal) * 100).toFixed(1)}% <span className="text-xs font-medium text-white/40 ml-1">of total wealth</span>
                          </div>
                        </div>
                        <div className="p-2 bg-amber-500/10 rounded-xl">
                          <PieIcon className="w-6 h-6 text-amber-400" />
                        </div>
                      </div>
                    ) : (
                      <div className="text-muted-foreground italic text-sm py-2">No assets recorded</div>
                    )}
                  </CardContent>
                </Card>

                {/* TOP MOVERS (MoM) */}
                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Top Movers (MoM)</span>
                      <Activity className="w-4 h-4 text-[#38bdf8]" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {activeMonthIndex > 0 ? (
                      <>
                        {monthMovers.topGainer ? (
                          <div className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-1.5 font-medium text-white">
                              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                              {monthMovers.topGainer.category}
                            </span>
                            <span className="font-mono text-emerald-400 font-semibold">
                              +{monthMovers.topGainer.variance.toLocaleString()}
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground">No gainers this month</div>
                        )}
                        {monthMovers.biggestDrag ? (
                          <div className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-1.5 font-medium text-white/80">
                              <ArrowDownRight className="w-4 h-4 text-red-400" />
                              {monthMovers.biggestDrag.category}
                            </span>
                            <span className="font-mono text-red-400 font-semibold">
                              {monthMovers.biggestDrag.variance.toLocaleString()}
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-emerald-400/70">No declining assets</div>
                        )}
                      </>
                    ) : (
                      <div className="text-sm text-muted-foreground">Needs previous month</div>
                    )}
                  </CardContent>
                </Card>

                {/* NDB CURRENCY SPLIT */}
                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>NDB Currency Split</span>
                      <DollarSign className="w-4 h-4 text-sky-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {monthNdbMix && monthNdbMix.hasSplit ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-sky-300 font-semibold">LKR {monthNdbMix.lkrPct.toFixed(0)}%</span>
                          <span className="text-emerald-300 font-semibold">USD {monthNdbMix.usdPct.toFixed(0)}%</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                          <div className="bg-sky-400 h-full" style={{ width: `${monthNdbMix.lkrPct}%` }} />
                          <div className="bg-emerald-400 h-full" style={{ width: `${monthNdbMix.usdPct}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                          <span>{(monthNdbMix.lkr / 1_000_000).toFixed(2)}M</span>
                          <span>USD = {monthNdbMix.usdOfWealthPct.toFixed(1)}% of wealth</span>
                          <span>{(monthNdbMix.usd / 1_000_000).toFixed(2)}M</span>
                        </div>
                      </div>
                    ) : monthNdbMix ? (
                      <div className="text-xs text-muted-foreground">
                        NDB total: <span className="text-white font-semibold">{monthNdbMix.total.toLocaleString()} LKR</span>. Click the split icon on NDB below to break down LKR &amp; USD.
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">No NDB balance this month</div>
                    )}
                  </CardContent>
                </Card>

                {/* TRAILING 3-MONTH AVG GAIN/LOSS */}
                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>{monthTrailing3Avg ? `${monthTrailing3Avg.count}-Mo Avg Pace` : "3-Mo Avg Pace"}</span>
                      <BarChart3 className="w-4 h-4 text-purple-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {monthTrailing3Avg ? (
                      <div>
                        <div className={`text-2xl font-bold font-mono ${monthTrailing3Avg.avg >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {monthTrailing3Avg.avg >= 0 ? '+' : ''}{Math.round(monthTrailing3Avg.avg).toLocaleString()} <span className="text-xs text-muted-foreground font-sans">LKR/mo</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          Annualized run-rate: {monthTrailing3Avg.avg >= 0 ? '+' : ''}{((monthTrailing3Avg.avg * 12) / 1_000_000).toFixed(1)}M / yr
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">Needs 2+ months</div>
                    )}
                  </CardContent>
                </Card>



                <Card className="lg:col-span-3 bg-white/5 border-white/10">
                  <CardHeader><CardTitle className="text-base text-center">Wealth Breakdown</CardTitle></CardHeader>
                  <CardContent>
                    <div className="h-[450px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={monthPieData} cx="50%" cy="50%" innerRadius={100} outerRadius={180} paddingAngle={2} dataKey="value" labelLine={false} label={renderCustomizedLabel}>
                            {monthPieData.map((e, i) => <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />)}
                          </Pie>
                          <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} />
                          <Legend verticalAlign="bottom" height={36} iconType="circle" />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
                
                <Card className="lg:col-span-3 bg-white/5 border-white/10">
                  <CardHeader><CardTitle className="flex items-center gap-2"><TableIcon className="w-5 h-5" /> Detailed Asset Variance</CardTitle></CardHeader>
                  <CardContent className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead>
                        <tr className="border-b border-white/10 text-muted-foreground">
                          <th className="pb-3 px-2 font-medium">Asset</th>
                          <th className="pb-3 px-2 font-medium text-right">Current Amount</th>
                          <th className="pb-3 px-2 font-medium text-right">Previous Amount</th>
                          <th className="pb-3 px-2 font-medium text-right">Variance</th>
                          <th className="pb-3 px-2 font-medium text-right w-16"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthTableData.map(row => {
                          const isEditingRow = editingKey === row.category;
                          const isEditingNdb = isEditingRow && row.category === "NDB";
                          const parsedNdbSum =
                            (editNdbLkr.trim() !== "" && !isNaN(parseFloat(editNdbLkr)) ? parseFloat(editNdbLkr) : 0) +
                            (editNdbUsd.trim() !== "" && !isNaN(parseFloat(editNdbUsd)) ? parseFloat(editNdbUsd) : 0);

                          return (
                            <React.Fragment key={row.category}>
                              <tr className="border-b border-white/5 hover:bg-white/5 transition-colors">
                                <td className="py-4 px-2 font-medium">{row.category}</td>
                                <td className="py-4 px-2 text-right">
                                  {isEditingRow && !isEditingNdb ? (
                                    <Input
                                      type="number"
                                      value={editAmount}
                                      onChange={(e) => setEditAmount(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") handleSaveCategoryEdit(row.category);
                                        if (e.key === "Escape") setEditingKey(null);
                                      }}
                                      className="h-8 w-40 ml-auto text-right bg-background/60 border-white/20"
                                      autoFocus
                                    />
                                  ) : (
                                    `${row.current.toLocaleString()} LKR`
                                  )}
                                </td>
                                <td className="py-4 px-2 text-right text-muted-foreground">{row.previous > 0 ? row.previous.toLocaleString() + ' LKR' : '-'}</td>
                                <td className={`py-4 px-2 text-right font-medium ${row.variance === 0 ? 'text-muted-foreground' : row.variance > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                   {row.variance > 0 ? '+' : ''}{row.variance.toLocaleString()} LKR 
                                   {row.previous > 0 && <span className="text-xs ml-2 opacity-80">({row.variance > 0 ? '+' : ''}{row.percentChange.toFixed(1)}%)</span>}
                                </td>
                                <td className="py-4 px-2 text-right">
                                  {isEditingRow && !isEditingNdb ? (
                                    <div className="flex items-center justify-end gap-1">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                                        disabled={isSavingEdit}
                                        onClick={() => handleSaveCategoryEdit(row.category)}
                                        title="Save"
                                      >
                                        <Check className="w-4 h-4" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-white hover:bg-white/10"
                                        disabled={isSavingEdit}
                                        onClick={() => setEditingKey(null)}
                                        title="Cancel"
                                      >
                                        <X className="w-4 h-4" />
                                      </Button>
                                    </div>
                                  ) : !isEditingNdb ? (
                                    <div className="flex items-center justify-end gap-1">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-muted-foreground hover:text-white hover:bg-white/10"
                                        onClick={() => startEditCategory(row.category, row.current, row.subRows)}
                                        title={row.category === "NDB" ? "Split / Edit NDB (LKR & USD)" : `Edit ${row.category}`}
                                      >
                                        {row.category === "NDB" ? (
                                          <Split className="w-3.5 h-3.5" />
                                        ) : (
                                          <Pencil className="w-3.5 h-3.5" />
                                        )}
                                      </Button>
                                    </div>
                                  ) : null}
                                </td>
                              </tr>

                              {isEditingNdb && (
                                <tr className="border-b border-primary/20 bg-primary/5">
                                  <td colSpan={5} className="p-4">
                                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                                      <div className="flex flex-wrap items-end gap-4">
                                        <div className="space-y-1">
                                          <label className="text-xs text-muted-foreground block">NDB — LKR (LKR)</label>
                                          <Input
                                            type="number"
                                            placeholder="0.00"
                                            value={editNdbLkr}
                                            onChange={(e) => setEditNdbLkr(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter") handleSaveCategoryEdit("NDB");
                                              if (e.key === "Escape") setEditingKey(null);
                                            }}
                                            className="h-9 w-44 bg-background/60 border-white/20"
                                            autoFocus
                                          />
                                        </div>
                                        <div className="space-y-1">
                                          <label className="text-xs text-muted-foreground block">NDB — USD (LKR)</label>
                                          <Input
                                            type="number"
                                            placeholder="0.00"
                                            value={editNdbUsd}
                                            onChange={(e) => setEditNdbUsd(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter") handleSaveCategoryEdit("NDB");
                                              if (e.key === "Escape") setEditingKey(null);
                                            }}
                                            className="h-9 w-44 bg-background/60 border-white/20"
                                          />
                                        </div>
                                        <div className="text-xs pb-2 space-y-0.5">
                                          <div className="text-muted-foreground">
                                            New Total: <span className="font-bold text-white">{parsedNdbSum.toLocaleString()} LKR</span>
                                          </div>
                                          {row.current > 0 && parsedNdbSum !== row.current && (
                                            <div className="text-amber-400">
                                              Diff vs current ({row.current.toLocaleString()}): {parsedNdbSum - row.current > 0 ? "+" : ""}{(parsedNdbSum - row.current).toLocaleString()} LKR
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Button
                                          size="sm"
                                          className="h-9 bg-primary text-primary-foreground font-semibold"
                                          disabled={isSavingEdit}
                                          onClick={() => handleSaveCategoryEdit("NDB")}
                                        >
                                          <Check className="w-4 h-4 mr-1" /> Save NDB
                                        </Button>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          className="h-9 border-white/10"
                                          disabled={isSavingEdit}
                                          onClick={() => setEditingKey(null)}
                                        >
                                          <X className="w-4 h-4 mr-1" /> Cancel
                                        </Button>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}

                              {!isEditingNdb && row.subRows.map(sub => {
                                const subEditKey = `${row.category}::${sub.subCategory}`;
                                const isEditingSub = editingKey === subEditKey;
                                return (
                                  <tr key={`${row.category}-${sub.subCategory}`} className="border-b border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-colors text-xs">
                                    <td className="py-2.5 pl-8 pr-2 text-muted-foreground font-medium flex items-center gap-2">
                                      <span className="text-white/30">└</span>
                                      <span>{row.category} — {sub.subCategory}</span>
                                    </td>
                                    <td className="py-2.5 px-2 text-right text-white/80">
                                      {isEditingSub ? (
                                        <Input
                                          type="number"
                                          value={editAmount}
                                          onChange={(e) => setEditAmount(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter") handleSaveSubCategoryEdit(row.category, sub.subCategory);
                                            if (e.key === "Escape") setEditingKey(null);
                                          }}
                                          className="h-7 w-36 ml-auto text-right text-xs bg-background/60 border-white/20"
                                          autoFocus
                                        />
                                      ) : (
                                        `${sub.current.toLocaleString()} LKR`
                                      )}
                                    </td>
                                    <td className="py-2.5 px-2 text-right text-muted-foreground">{sub.previous > 0 ? sub.previous.toLocaleString() + ' LKR' : '-'}</td>
                                    <td className={`py-2.5 px-2 text-right font-medium ${sub.variance === 0 ? 'text-muted-foreground' : sub.variance > 0 ? 'text-emerald-400/90' : 'text-red-400/90'}`}>
                                      {sub.variance > 0 ? '+' : ''}{sub.variance.toLocaleString()} LKR
                                      {sub.previous > 0 && <span className="ml-2 opacity-80">({sub.variance > 0 ? '+' : ''}{sub.percentChange.toFixed(1)}%)</span>}
                                    </td>
                                    <td className="py-2.5 px-2 text-right">
                                      {isEditingSub ? (
                                        <div className="flex items-center justify-end gap-1">
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                                            disabled={isSavingEdit}
                                            onClick={() => handleSaveSubCategoryEdit(row.category, sub.subCategory)}
                                            title="Save"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6 text-muted-foreground hover:text-white hover:bg-white/10"
                                            disabled={isSavingEdit}
                                            onClick={() => setEditingKey(null)}
                                            title="Cancel"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </Button>
                                        </div>
                                      ) : (
                                        <div className="flex items-center justify-end gap-1">
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6 text-muted-foreground hover:text-white hover:bg-white/10"
                                            onClick={() => startEditSubCategory(row.category, sub.subCategory, sub.current)}
                                            title={`Edit ${row.category} — ${sub.subCategory}`}
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                                            disabled={isSavingEdit}
                                            onClick={() => handleDeleteRecord(row.category, sub.subCategory)}
                                            title={`Remove ${row.category} — ${sub.subCategory}`}
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </Button>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>

              </div>
            ) : (<p className="p-8 text-center text-muted-foreground">Month data not available.</p>)}
          </TabsContent>

          <TabsContent value="year" className="mt-6 space-y-6">
            <div className="flex items-center">
              <Select value={viewYear} onValueChange={(val) => { if(val) setViewYear(val); }}>
                <SelectTrigger className="w-[200px] text-lg font-bold bg-background/40 border-white/10 h-12 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{Array.from(new Set(sortedMonths.map(m => m.year))).map(y => <SelectItem key={y} value={y}>{y} FY</SelectItem>)}</SelectContent>
              </Select>
            </div>

            {fyMonths.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-2">
                <Card className="bg-gradient-to-bl from-emerald-900/40 to-background border-emerald-500/20 shadow-xl">
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-emerald-200">Ending Wealth</CardTitle></CardHeader>
                  <CardContent><div className="text-4xl font-black text-white">{fyTotal.toLocaleString()} <span className="text-lg text-emerald-300 font-medium">LKR</span></div></CardContent>
                </Card>

                <Card className="bg-white/5 border-white/10">
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">FY Variance (vs Prev FY ending)</CardTitle></CardHeader>
                  <CardContent>
                    {prevFyTotal > 0 ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <div className={`text-3xl font-bold ${fyVariance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fyVariance > 0 ? '+' : ''}{fyVariance.toLocaleString()} <span className="text-base text-muted-foreground mr-2 font-medium">LKR</span></div>
                          {fyVariance >= 0 ? <TrendingUp className="w-7 h-7 text-emerald-400 shrink-0" /> : <TrendingDown className="w-7 h-7 text-red-400 shrink-0" />}
                        </div>
                        {fyVariancePct !== null && (
                          <div className={`text-xs font-semibold ${fyVariancePct >= 0 ? 'text-emerald-400/80' : 'text-red-400/80'}`}>
                            {fyVariancePct >= 0 ? '+' : ''}{fyVariancePct.toFixed(1)}% YoY
                          </div>
                        )}
                      </div>
                    ) : (<div className="text-xl font-medium text-muted-foreground mt-2">No Prev FY data</div>)}
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>FY Avg Monthly Gain</span>
                      <BarChart3 className="w-4 h-4 text-[#38bdf8]" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {fyStats ? (
                      <div>
                        <div className={`text-2xl font-bold font-mono ${fyStats.avg >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {fyStats.avg >= 0 ? '+' : ''}{Math.round(fyStats.avg).toLocaleString()} <span className="text-xs text-muted-foreground font-sans">LKR/mo</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {fyStats.positiveCount} / {fyStats.totalCount} positive months ({((fyStats.positiveCount / fyStats.totalCount) * 100).toFixed(0)}% win rate)
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">Needs 2+ months</div>
                    )}
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Best &amp; Worst Month (FY)</span>
                      <Award className="w-4 h-4 text-amber-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    {fyStats ? (
                      <>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Best: <span className="text-white font-semibold">{fyStats.best.month}</span></span>
                          <span className="font-mono font-semibold text-emerald-400">
                            {fyStats.best["Gain/Loss"] >= 0 ? '+' : ''}{(fyStats.best["Gain/Loss"] / 1_000_000).toFixed(2)}Mn
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Worst: <span className="text-white font-semibold">{fyStats.worst.month}</span></span>
                          <span className={`font-mono font-semibold ${fyStats.worst["Gain/Loss"] >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {fyStats.worst["Gain/Loss"] >= 0 ? '+' : ''}{(fyStats.worst["Gain/Loss"] / 1_000_000).toFixed(2)}Mn
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-muted-foreground">Needs 2+ months</div>
                    )}
                  </CardContent>
                </Card>



                <Card className="lg:col-span-2 bg-white/5 border-white/10">
                  <CardHeader><CardTitle className="flex items-center gap-2"><LineChartIcon className="w-5 h-5 text-blue-400" /> Total Assets Trend</CardTitle></CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={fyTrendData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                          <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} domain={['auto', 'auto']} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                          <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} contentStyle={{backgroundColor: '#242932', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9', fontFamily: "'IBM Plex Mono', monospace"}} />
                          <Line type="monotone" dataKey="Total Assets" stroke="#38bdf8" strokeWidth={3} activeDot={{ r: 6, fill: "#38bdf8", stroke: "#14171c" }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2 bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none">
                  <CardHeader><CardTitle className="flex items-center gap-2 text-[#f1f5f9]"><LineChartIcon className="w-5 h-5 text-[#38bdf8]" /> Net Worth Over Time (Capital Stack)</CardTitle></CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={fyStackedAreaData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                          <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} domain={['auto', 'auto']} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                          <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} contentStyle={{backgroundColor: '#242932', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9', fontFamily: "'IBM Plex Mono', monospace"}} />
                          {fyCategories.map((cat, idx) => (
                            <Area key={cat} type="monotone" dataKey={cat} stackId="1" stroke={COLORS[idx % COLORS.length]} fill={COLORS[idx % COLORS.length]} fillOpacity={0.6} activeDot={{ r: 5 }} />
                          ))}
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2 bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none">
                  <CardHeader><CardTitle className="flex items-center gap-2 text-[#f1f5f9]"><TrendingUp className="w-5 h-5 text-[#22c55e]" /> Monthly Absolute Gain/Loss</CardTitle></CardHeader>
                  <CardContent>
                    <div className="h-[250px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={fyGainLossData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                          <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} domain={['auto', 'auto']} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                          <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} contentStyle={{backgroundColor: '#242932', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9', fontFamily: "'IBM Plex Mono', monospace"}} />
                          <Line type="monotone" dataKey="Gain/Loss" stroke="rgba(255,255,255,0.15)" strokeWidth={2} dot={renderGainLossDot} activeDot={{ r: 6, fill: '#f1f5f9', strokeWidth: 0 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <div className="lg:col-span-2 mt-4 mb-2">
                  <h3 className="text-xl font-bold px-2">Asset Category Deep-Dive</h3>
                </div>
                
                <div className="lg:col-span-2 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {fyCategories.map((cat, idx) => (
                      <Card key={cat} className="bg-white/5 border-white/10">
                        <CardHeader className="pb-0" ><CardTitle className="text-sm text-muted-foreground">{cat} Trend</CardTitle></CardHeader>
                        <CardContent className="pt-4">
                          <div className="h-[200px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={getCategoryTrend(cat)} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="month" stroke="#888888" fontSize={10} tickLine={false} axisLine={false} />
                                <YAxis stroke="#888888" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} width={40} domain={['auto', 'auto']} />
                                <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} />
                                <Line type="monotone" dataKey={cat} stroke={COLORS[idx % COLORS.length]} strokeWidth={2} dot={false} activeDot={{ r: 6 }} />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </CardContent>
                      </Card>
                  ))}
                </div>

                <Card className="lg:col-span-2 bg-white/5 border-white/10 mt-6">
                  <CardHeader><CardTitle className="flex items-center gap-2"><TableIcon className="w-5 h-5 text-emerald-400" /> Year-End Asset Distribution & Variance</CardTitle></CardHeader>
                  <CardContent className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead>
                        <tr className="border-b border-white/10 text-muted-foreground">
                          <th className="pb-3 px-2 font-medium">Asset</th><th className="pb-3 px-2 font-medium text-right">Final Amount</th><th className="pb-3 px-2 font-medium text-right">Last Year</th><th className="pb-3 px-2 font-medium text-right">YoY Variance</th><th className="pb-3 px-2 font-medium text-right">Portfolio %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fyEndingTableData.map((row, idx) => (
                          <React.Fragment key={row.category}>
                            <tr className="border-b border-white/5 hover:bg-white/5 transition-colors">
                              <td className="py-4 px-2 font-medium flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full" style={{backgroundColor: COLORS[idx % COLORS.length]}}></span> {row.category}
                              </td>
                              <td className="py-4 px-2 text-right">{row.amount.toLocaleString()} LKR</td>
                              <td className="py-4 px-2 text-right text-muted-foreground">{row.previous > 0 ? row.previous.toLocaleString() + ' LKR' : '-'}</td>
                              <td className={`py-4 px-2 text-right font-medium ${row.variance === 0 ? 'text-muted-foreground' : row.variance > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                 {row.variance > 0 ? '+' : ''}{row.variance.toLocaleString()} LKR 
                                 {row.previous > 0 && <span className="text-xs ml-2 opacity-80">({row.variance > 0 ? '+' : ''}{row.percentChange.toFixed(1)}%)</span>}
                              </td>
                              <td className="py-4 px-2 text-right font-medium text-primary bg-primary/5 rounded-r-lg">{row.percentage.toFixed(1)}%</td>
                            </tr>
                            {row.subRows.map(sub => (
                              <tr key={`${row.category}-${sub.subCategory}`} className="border-b border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-colors text-xs">
                                <td className="py-2.5 pl-9 pr-2 text-muted-foreground font-medium flex items-center gap-2">
                                  <span className="text-white/30">└</span>
                                  <span>{row.category} — {sub.subCategory}</span>
                                </td>
                                <td className="py-2.5 px-2 text-right text-white/80">{sub.amount.toLocaleString()} LKR</td>
                                <td className="py-2.5 px-2 text-right text-muted-foreground">{sub.previous > 0 ? sub.previous.toLocaleString() + ' LKR' : '-'}</td>
                                <td className={`py-2.5 px-2 text-right font-medium ${sub.variance === 0 ? 'text-muted-foreground' : sub.variance > 0 ? 'text-emerald-400/90' : 'text-red-400/90'}`}>
                                  {sub.variance > 0 ? '+' : ''}{sub.variance.toLocaleString()} LKR
                                  {sub.previous > 0 && <span className="ml-2 opacity-80">({sub.variance > 0 ? '+' : ''}{sub.percentChange.toFixed(1)}%)</span>}
                                </td>
                                <td className="py-2.5 px-2 text-right font-medium text-primary/80 bg-primary/5 rounded-r-lg">{sub.percentage.toFixed(1)}%</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>

              </div>
            ) : (<p className="p-8 text-center text-muted-foreground">No data available for this financial year.</p>)}
          </TabsContent>

          <TabsContent value="full" className="mt-6 space-y-6">
            {fullStats && (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>All-Time Net Growth</span>
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold font-mono ${fullStats.allTimeGrowth >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {fullStats.allTimeGrowth >= 0 ? '+' : ''}{(fullStats.allTimeGrowth / 1_000_000).toFixed(2)}Mn <span className="text-xs text-muted-foreground font-sans">LKR</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2">
                      <span className={fullStats.allTimeGrowthPct >= 0 ? 'text-emerald-400/90 font-semibold' : 'text-red-400/90 font-semibold'}>
                        {fullStats.allTimeGrowthPct >= 0 ? '+' : ''}{fullStats.allTimeGrowthPct.toFixed(1)}%
                      </span>
                      {fullStats.cagr !== null && (
                        <span>• {fullStats.cagr.toFixed(1)}% CAGR</span>
                      )}
                      <span>({fullStats.firstLabel} → {fullStats.latestLabel})</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>All-Time High &amp; Drawdown</span>
                      <Award className="w-4 h-4 text-amber-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold font-mono text-white">
                      {(fullStats.athValue / 1_000_000).toFixed(2)}Mn <span className="text-xs text-muted-foreground font-sans">LKR</span>
                    </div>
                    <div className="text-xs mt-1 flex items-center justify-between">
                      <span className="text-muted-foreground">Peak: {fullStats.athMonth}</span>
                      {fullStats.isAtAth ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">At ATH</span>
                      ) : (
                        <span className="text-red-400 font-mono font-semibold">
                          {fullStats.drawdownPct.toFixed(1)}% ({(fullStats.drawdown / 1_000_000).toFixed(2)}Mn)
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Monthly Wealth Velocity</span>
                      <BarChart3 className="w-4 h-4 text-[#38bdf8]" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold font-mono ${fullStats.avgMonthlyGain >= 0 ? 'text-[#38bdf8]' : 'text-red-400'}`}>
                      {fullStats.avgMonthlyGain >= 0 ? '+' : ''}{Math.round(fullStats.avgMonthlyGain).toLocaleString()} <span className="text-xs text-muted-foreground font-sans">LKR/mo</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Last {fullStats.recent6Count}m avg:{' '}
                      <span className={`font-mono font-semibold ${fullStats.trailing6MoAvg >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {fullStats.trailing6MoAvg >= 0 ? '+' : ''}{(fullStats.trailing6MoAvg / 1_000_000).toFixed(2)}Mn/mo
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Monthly Win Rate</span>
                      <Activity className="w-4 h-4 text-emerald-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold font-mono text-white">
                      {fullStats.winRate.toFixed(0)}% <span className="text-xs text-muted-foreground font-sans font-normal">({fullStats.positiveMonths}/{fullStats.totalDeltaMonths} months)</span>
                    </div>
                    {fullStats.bestMonth && fullStats.worstMonth && (
                      <div className="text-xs text-muted-foreground mt-1 flex items-center justify-between gap-2">
                        <span className="text-emerald-400 font-mono">Best: +{(fullStats.bestMonth["Gain/Loss"] / 1_000_000).toFixed(2)}M</span>
                        <span className="text-red-400 font-mono">Worst: {(fullStats.worstMonth["Gain/Loss"] / 1_000_000).toFixed(2)}M</span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Momentum &amp; Streak</span>
                      <Flame className="w-4 h-4 text-orange-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${fullStats.currentStreakType === 'gain' ? 'text-emerald-400' : fullStats.currentStreakType === 'loss' ? 'text-red-400' : 'text-muted-foreground'}`}>
                      {fullStats.currentStreak > 0
                        ? `${fullStats.currentStreak}-Month ${fullStats.currentStreakType === 'gain' ? 'Gain' : 'Drop'}`
                        : "Flat"}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Longest positive streak: <span className="text-white font-semibold">{fullStats.longestPositiveStreak} months</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Latest NDB Currency Mix</span>
                      <DollarSign className="w-4 h-4 text-sky-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {fullStats.latestNdb.hasSplit ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-sky-300 font-semibold">LKR {fullStats.latestNdb.lkrPct.toFixed(0)}%</span>
                          <span className="text-emerald-300 font-semibold">USD {fullStats.latestNdb.usdPct.toFixed(0)}%</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                          <div className="bg-sky-400 h-full" style={{ width: `${fullStats.latestNdb.lkrPct}%` }} />
                          <div className="bg-emerald-400 h-full" style={{ width: `${fullStats.latestNdb.usdPct}%` }} />
                        </div>
                        <div className="text-xs text-muted-foreground">
                          USD share of total wealth: <span className="text-white font-mono font-semibold">{fullStats.latestNdb.usdOfWealthPct.toFixed(1)}%</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Latest NDB ({fullStats.latestLabel}): <span className="text-white font-mono font-semibold">{(fullStats.latestNdb.total / 1_000_000).toFixed(2)}Mn</span> (not split yet)
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
            <div className="grid gap-6">
              <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none">
                <CardHeader><CardTitle className="flex items-center gap-2 text-[#f1f5f9]"><LineChartIcon className="w-5 h-5 text-[#38bdf8]" /> All-Time Assets Trend</CardTitle></CardHeader>
                <CardContent>
                  <div className="h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={fullTrendData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                        <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} domain={['auto', 'auto']} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                        <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} contentStyle={{backgroundColor: '#242932', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9', fontFamily: "'IBM Plex Mono', monospace"}} />
                        <Line type="monotone" dataKey="Total Assets" stroke="#38bdf8" strokeWidth={3} dot={{ r: 3, fill: '#38bdf8' }} activeDot={{ r: 6, fill: "#38bdf8", stroke: "#14171c" }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none">
                <CardHeader><CardTitle className="flex items-center gap-2 text-[#f1f5f9]"><LineChartIcon className="w-5 h-5 text-[#38bdf8]" /> Capital Stack Evolution (Full Portfolio)</CardTitle></CardHeader>
                <CardContent>
                  <div className="h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={fullStackedAreaData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                        <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} domain={['auto', 'auto']} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                        <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} contentStyle={{backgroundColor: '#242932', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9', fontFamily: "'IBM Plex Mono', monospace"}} />
                        {fullCategories.map((cat, idx) => (
                          <Area key={cat} type="monotone" dataKey={cat} stackId="1" stroke={COLORS[idx % COLORS.length]} fill={COLORS[idx % COLORS.length]} fillOpacity={0.6} />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none">
                <CardHeader><CardTitle className="flex items-center gap-2 text-[#f1f5f9]"><TrendingUp className="w-5 h-5 text-[#22c55e]" /> All-Time Monthly Gain/Loss</CardTitle></CardHeader>
                <CardContent>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={fullGainLossData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
                        <YAxis
                          stroke="#64748b"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          domain={[-2000000, 2000000]}
                          ticks={[-2000000, -1000000, 0, 1000000, 2000000]}
                          allowDataOverflow={true}
                          tickFormatter={(val) => {
                            const mn = val / 1000000;
                            if (mn === 0) return "0";
                            return `${mn > 0 ? "+" : ""}${mn}Mn`;
                          }}
                          style={{ fontFamily: "'IBM Plex Mono', monospace" }}
                        />
                        <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" strokeDasharray="3 3" />
                        <Tooltip formatter={(val: any) => val.toLocaleString() + ' LKR'} contentStyle={{backgroundColor: '#242932', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f1f5f9', fontFamily: "'IBM Plex Mono', monospace"}} />
                        <Line type="monotone" dataKey="Gain/Loss" stroke="rgba(255,255,255,0.15)" strokeWidth={2} dot={renderGainLossDot} activeDot={{ r: 6, fill: '#f1f5f9', strokeWidth: 0 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Predicted Target vs Actual Wealth Trajectory */}
              <TargetVsActualChart sortedMonths={sortedMonths} getMonthTotal={getMonthTotal} />
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
