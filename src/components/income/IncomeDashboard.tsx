"use client";

import React, { useState, useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { useIncome } from "@/context/IncomeContext";
import {
  useTax,
  FINANCIAL_YEAR_MONTHS,
  currentFinancialYear,
  currentFinancialMonth,
} from "@/context/TaxContext";
import { AddIncomeModal } from "./AddIncomeModal";
import {
  Trash2,
  ChevronLeft,
  ChevronRight,
  Users,
  User as UserIcon,
  TrendingUp,
  Briefcase,
  Layers,
  History,
} from "lucide-react";
import { IncomeRecord, IncomeUser } from "@/actions/income";

type FilterUser = IncomeUser | "Household";
type ViewMode = "monthly" | "fy" | "full";

const PASSIVE_COLORS: Record<string, string> = {
  "LKR FD": "#38bdf8",
  "USD FD": "#94a3b8",
  "UT - Income Fund": "#eab308",
  "UT - Equity Fund": "#ef4444",
  "TBill": "#f97316",
  "Dividends": "#22c55e",
  "Stock Market": "#a855f7",
  "NDB Wealth": "#14b8a6",
};

const TYPE_COLORS = {
  Salary: "#38bdf8",
  "Passive Income": "#22c55e",
};

const SPLIT_COLORS = {
  "Janitha Salary": "#38bdf8",
  "Vindya Salary": "#a855f7",
  "Passive Income": "#22c55e",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#242932",
  borderColor: "rgba(255, 255, 255, 0.1)",
  borderRadius: "8px",
  color: "#f1f5f9",
  fontFamily: "'IBM Plex Mono', monospace",
};

const LEGEND_STYLE = {
  fontFamily: "'IBM Plex Mono', monospace",
  fontSize: "11px",
  color: "#94a3b8",
};

function parseFYStartYear(fy: string): number {
  const start = Number(fy.split("/")[0]);
  return Number.isFinite(start) ? start : 0;
}

function getMonthSortKey(fy: string, month: string): number {
  const startYear = parseFYStartYear(fy);
  const mIdx = FINANCIAL_YEAR_MONTHS.indexOf(
    month as (typeof FINANCIAL_YEAR_MONTHS)[number]
  );
  return startYear * 12 + (mIdx === -1 ? 0 : mIdx);
}

function formatFullMonthLabel(fy: string, month: string): string {
  const [startStr = "", endStr = ""] = fy.split("/");
  const mIdx = FINANCIAL_YEAR_MONTHS.indexOf(
    month as (typeof FINANCIAL_YEAR_MONTHS)[number]
  );
  // Apr..Dec belong to startYear, Jan..Mar belong to endYear
  const calYear = mIdx >= 9 ? endStr : startStr;
  return calYear ? `${month} '${calYear.slice(-2)}` : month;
}

function summarizeRecords(records: IncomeRecord[]) {
  let janithaSalary = 0;
  let vindyaSalary = 0;
  let passive = 0;
  const passiveBreakdown: Record<string, number> = {};

  for (const r of records) {
    if (r.type === "Salary") {
      if (r.user === "Janitha") janithaSalary += r.amount;
      else if (r.user === "Vindya") vindyaSalary += r.amount;
    } else if (r.type === "Passive Income") {
      passive += r.amount;
      const cat = r.category || "Other";
      passiveBreakdown[cat] = (passiveBreakdown[cat] || 0) + r.amount;
    }
  }

  const salary = janithaSalary + vindyaSalary;
  const total = salary + passive;

  return {
    total,
    salary,
    janithaSalary,
    vindyaSalary,
    passive,
    passiveBreakdown,
  };
}

function buildMonthBucket(
  label: string,
  records: IncomeRecord[],
  passiveCategories: string[]
) {
  let janithaSalary = 0;
  let vindyaSalary = 0;
  let passive = 0;

  const bucket: Record<string, string | number> = {
    month: label,
    "Janitha Salary": 0,
    "Vindya Salary": 0,
    "Passive Income": 0,
    Salary: 0,
  };

  for (const cat of passiveCategories) {
    bucket[cat] = 0;
  }

  for (const r of records) {
    if (r.type === "Salary") {
      if (r.user === "Janitha") janithaSalary += r.amount;
      else if (r.user === "Vindya") vindyaSalary += r.amount;
    } else if (r.type === "Passive Income") {
      passive += r.amount;
      const cat = r.category || "Other";
      bucket[cat] = ((bucket[cat] as number) || 0) + r.amount;
    }
  }

  bucket["Janitha Salary"] = janithaSalary;
  bucket["Vindya Salary"] = vindyaSalary;
  bucket["Passive Income"] = passive;
  bucket["Salary"] = janithaSalary + vindyaSalary;

  return bucket;
}

export function IncomeDashboard() {
  const { incomeRecords, deleteIncome } = useIncome();
  const { availableYears: taxYears } = useTax();

  const [selectedYear, setSelectedYear] = useState(currentFinancialYear());
  const [selectedMonth, setSelectedMonth] =
    useState<(typeof FINANCIAL_YEAR_MONTHS)[number]>(currentFinancialMonth());
  const [viewMode, setViewMode] = useState<ViewMode>("monthly");
  const [filterUser, setFilterUser] = useState<FilterUser>("Household");

  // Merge tax years with any financial years present in incomeRecords
  const availableYears = useMemo(() => {
    const fromIncome = incomeRecords.map((r) => r.financialYear);
    const merged = Array.from(new Set([...taxYears, ...fromIncome]));
    merged.sort((a, b) => b.localeCompare(a));
    return merged;
  }, [taxYears, incomeRecords]);

  // ─── Navigation Logic ───────────────────────────────────────────────────────
  const handlePrevMonth = () => {
    const currentIndex = FINANCIAL_YEAR_MONTHS.indexOf(selectedMonth);
    if (currentIndex === 0) {
      const [start, end] = selectedYear.split("/").map(Number);
      const prevFY = `${start - 1}/${end - 1}`;
      if (availableYears.includes(prevFY)) {
        setSelectedYear(prevFY);
        setSelectedMonth(
          FINANCIAL_YEAR_MONTHS[FINANCIAL_YEAR_MONTHS.length - 1]
        );
      }
    } else {
      setSelectedMonth(FINANCIAL_YEAR_MONTHS[currentIndex - 1]);
    }
  };

  const handleNextMonth = () => {
    const currentIndex = FINANCIAL_YEAR_MONTHS.indexOf(selectedMonth);
    if (currentIndex === FINANCIAL_YEAR_MONTHS.length - 1) {
      const [start, end] = selectedYear.split("/").map(Number);
      const nextFY = `${start + 1}/${end + 1}`;
      if (availableYears.includes(nextFY)) {
        setSelectedYear(nextFY);
        setSelectedMonth(FINANCIAL_YEAR_MONTHS[0]);
      }
    } else {
      setSelectedMonth(FINANCIAL_YEAR_MONTHS[currentIndex + 1]);
    }
  };

  // ─── Data Filtering ─────────────────────────────────────────────────────────
  const userFilteredRecords = useMemo(() => {
    return incomeRecords.filter(
      (r) => filterUser === "Household" || r.user === filterUser
    );
  }, [incomeRecords, filterUser]);

  const fyFilteredRecords = useMemo(() => {
    return userFilteredRecords.filter((r) => r.financialYear === selectedYear);
  }, [userFilteredRecords, selectedYear]);

  const periodRecords = useMemo(() => {
    return viewMode === "full" ? userFilteredRecords : fyFilteredRecords;
  }, [viewMode, userFilteredRecords, fyFilteredRecords]);

  const monthlyData = useMemo(() => {
    return fyFilteredRecords.filter((r) => r.month === selectedMonth);
  }, [fyFilteredRecords, selectedMonth]);

  const monthlySummary = useMemo(
    () => summarizeRecords(monthlyData),
    [monthlyData]
  );

  const periodSummary = useMemo(
    () => summarizeRecords(periodRecords),
    [periodRecords]
  );

  // Ordered list of passive categories that have data in the active period (FY or Full)
  const activePassiveCategories = useMemo(() => {
    const present = new Set<string>();
    for (const r of periodRecords) {
      if (r.type === "Passive Income") {
        present.add(r.category || "Other");
      }
    }
    const orderedKnown = Object.keys(PASSIVE_COLORS).filter((cat) =>
      present.has(cat)
    );
    const extras = Array.from(present).filter(
      (cat) => !Object.prototype.hasOwnProperty.call(PASSIVE_COLORS, cat)
    );
    return [...orderedKnown, ...extras];
  }, [periodRecords]);

  // ─── Chart Data (FY & Full) ─────────────────────────────────────────────────
  const fyChartData = useMemo(() => {
    return FINANCIAL_YEAR_MONTHS.map((m) => {
      const records = fyFilteredRecords.filter((r) => r.month === m);
      return buildMonthBucket(m, records, activePassiveCategories);
    });
  }, [fyFilteredRecords, activePassiveCategories]);

  const fullChartData = useMemo(() => {
    if (userFilteredRecords.length === 0) return [];

    // Group records by chronological month key
    const grouped = new Map<number, IncomeRecord[]>();
    let minKey = Infinity;
    let maxKey = -Infinity;

    for (const r of userFilteredRecords) {
      const key = getMonthSortKey(r.financialYear, r.month);
      if (key < minKey) minKey = key;
      if (key > maxKey) maxKey = key;
      const list = grouped.get(key) || [];
      list.push(r);
      grouped.set(key, list);
    }

    const result: Record<string, string | number>[] = [];
    for (let key = minKey; key <= maxKey; key++) {
      const fyStart = Math.floor(key / 12);
      const mIdx = key % 12;
      const fy = `${fyStart}/${fyStart + 1}`;
      const month = FINANCIAL_YEAR_MONTHS[mIdx];
      const label = formatFullMonthLabel(fy, month);
      const records = grouped.get(key) || [];
      result.push(buildMonthBucket(label, records, activePassiveCategories));
    }

    return result;
  }, [userFilteredRecords, activePassiveCategories]);

  const periodChartData = viewMode === "full" ? fullChartData : fyChartData;

  // Number of elapsed/recorded months in the active period for monthly average calculations
  const activeMonthCount = useMemo(() => {
    if (viewMode === "full") {
      return Math.max(1, fullChartData.length);
    }
    const monthsWithData = fyChartData.filter(
      (d) =>
        (Number(d["Janitha Salary"]) || 0) +
          (Number(d["Vindya Salary"]) || 0) +
          (Number(d["Passive Income"]) || 0) >
        0
    ).length;
    return Math.max(1, monthsWithData);
  }, [viewMode, fullChartData, fyChartData]);

  // 3-way split pie data for FY and Full view
  const threeWayPieData = useMemo(() => {
    return [
      {
        name: "Janitha Salary",
        value: periodSummary.janithaSalary,
        color: SPLIT_COLORS["Janitha Salary"],
      },
      {
        name: "Vindya Salary",
        value: periodSummary.vindyaSalary,
        color: SPLIT_COLORS["Vindya Salary"],
      },
      {
        name: "Passive Income",
        value: periodSummary.passive,
        color: SPLIT_COLORS["Passive Income"],
      },
    ].filter((item) => item.value > 0);
  }, [periodSummary]);

  const periodLabel =
    viewMode === "full" ? "All Historical Data" : `FY ${selectedYear}`;

  const ledgerRecords = useMemo(() => {
    if (viewMode === "monthly") return monthlyData;
    if (viewMode === "fy") {
      return [...fyFilteredRecords].sort(
        (a, b) =>
          FINANCIAL_YEAR_MONTHS.indexOf(a.month as any) -
          FINANCIAL_YEAR_MONTHS.indexOf(b.month as any)
      );
    }
    // Full view: newest first chronologically
    return [...userFilteredRecords].sort(
      (a, b) =>
        getMonthSortKey(b.financialYear, b.month) -
        getMonthSortKey(a.financialYear, a.month)
    );
  }, [viewMode, monthlyData, fyFilteredRecords, userFilteredRecords]);

  const pct = (part: number, total: number) =>
    total > 0 ? `${((part / total) * 100).toFixed(1)}% of total` : "0% of total";

  return (
    <div className="space-y-6">
      {/* ─── Header Controls ─── */}
      <div className="flex flex-col xl:flex-row gap-4 items-start xl:items-center justify-between p-4 bg-card/40 backdrop-blur-md rounded-2xl border border-white/10">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex bg-background/50 p-1 rounded-xl border border-white/10">
            <Button
              variant={filterUser === "Household" ? "default" : "ghost"}
              onClick={() => setFilterUser("Household")}
              className="h-8 rounded-lg gap-2"
            >
              <Users className="h-4 w-4" />
              Household
            </Button>
            <Button
              variant={filterUser === "Janitha" ? "default" : "ghost"}
              onClick={() => setFilterUser("Janitha")}
              className="h-8 rounded-lg gap-2"
            >
              <UserIcon className="h-4 w-4" />
              Janitha
            </Button>
            <Button
              variant={filterUser === "Vindya" ? "default" : "ghost"}
              onClick={() => setFilterUser("Vindya")}
              className="h-8 rounded-lg gap-2"
            >
              <UserIcon className="h-4 w-4" />
              Vindya
            </Button>
          </div>

          {viewMode !== "full" && (
            <>
              <div className="h-8 w-px bg-white/10 hidden xl:block" />

              <Select
                value={selectedYear}
                onValueChange={(v) => {
                  if (v) setSelectedYear(v);
                }}
              >
                <SelectTrigger className="w-[140px] bg-background/50 border-white/10 font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}

          {viewMode === "monthly" && (
            <div className="flex items-center gap-1 bg-background/50 rounded-xl border border-white/10 p-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 hover:bg-white/5"
                onClick={handlePrevMonth}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Select
                value={selectedMonth}
                onValueChange={(v) => {
                  if (v) setSelectedMonth(v as any);
                }}
              >
                <SelectTrigger className="w-[100px] border-none bg-transparent font-medium focus:ring-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FINANCIAL_YEAR_MONTHS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 hover:bg-white/5"
                onClick={handleNextMonth}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          <div className="h-8 w-px bg-white/10 hidden xl:block" />

          <div className="flex bg-background/50 p-1 rounded-xl border border-white/10">
            <Button
              variant={viewMode === "monthly" ? "default" : "ghost"}
              onClick={() => setViewMode("monthly")}
              className="h-8 rounded-lg"
            >
              Monthly
            </Button>
            <Button
              variant={viewMode === "fy" ? "default" : "ghost"}
              onClick={() => setViewMode("fy")}
              className="h-8 rounded-lg"
            >
              FY View
            </Button>
            <Button
              variant={viewMode === "full" ? "default" : "ghost"}
              onClick={() => setViewMode("full")}
              className="h-8 rounded-lg gap-1.5"
            >
              <History className="h-3.5 w-3.5" />
              Full View
            </Button>
          </div>
        </div>

        <AddIncomeModal />
      </div>

      {/* ─── Summary Cards ─── */}
      {viewMode === "monthly" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border-white/10 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
              <TrendingUp className="h-24 w-24" />
            </div>
            <CardHeader className="pb-2">
              <CardDescription className="text-blue-400">
                Total Income
              </CardDescription>
              <CardTitle className="text-4xl font-black text-white/90">
                {monthlySummary.total.toLocaleString()}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground italic">
                Combined salary and passive earnings
              </p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border-white/10 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
              <Briefcase className="h-24 w-24" />
            </div>
            <CardHeader className="pb-2">
              <CardDescription className="text-purple-400">
                Salary Component
              </CardDescription>
              <CardTitle className="text-3xl font-black text-white/90">
                {monthlySummary.salary.toLocaleString()}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground italic">
                Primary employment income
              </p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border-white/10 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
              <Layers className="h-24 w-24" />
            </div>
            <CardHeader className="pb-2">
              <CardDescription className="text-emerald-400">
                Passive Component
              </CardDescription>
              <CardTitle className="text-3xl font-black text-white/90">
                {monthlySummary.passive.toLocaleString()}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground italic">
                Investments, FDs, and Dividends
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            filterUser === "Household" ? "xl:grid-cols-4" : "xl:grid-cols-3"
          } gap-6`}
        >
          <Card className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border-white/10 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
              <TrendingUp className="h-24 w-24" />
            </div>
            <CardHeader className="pb-2">
              <CardDescription className="text-blue-400">
                Total Income ({periodLabel})
              </CardDescription>
              <CardTitle className="text-3xl font-black text-white/90">
                {periodSummary.total.toLocaleString()}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground italic">
                Avg{" "}
                {Math.round(
                  periodSummary.total / activeMonthCount
                ).toLocaleString()}{" "}
                / mo
              </p>
            </CardContent>
          </Card>

          {(filterUser === "Household" || filterUser === "Janitha") && (
            <Card className="bg-gradient-to-br from-sky-500/10 to-cyan-500/10 border-white/10 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
                <Briefcase className="h-24 w-24" />
              </div>
              <CardHeader className="pb-2">
                <CardDescription className="text-sky-400">
                  Janitha Salary
                </CardDescription>
                <CardTitle className="text-3xl font-black text-white/90">
                  {periodSummary.janithaSalary.toLocaleString()}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground italic">
                  {pct(periodSummary.janithaSalary, periodSummary.total)}
                </p>
              </CardContent>
            </Card>
          )}

          {(filterUser === "Household" || filterUser === "Vindya") && (
            <Card className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border-white/10 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
                <Briefcase className="h-24 w-24" />
              </div>
              <CardHeader className="pb-2">
                <CardDescription className="text-purple-400">
                  Vindya Salary
                </CardDescription>
                <CardTitle className="text-3xl font-black text-white/90">
                  {periodSummary.vindyaSalary.toLocaleString()}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground italic">
                  {pct(periodSummary.vindyaSalary, periodSummary.total)}
                </p>
              </CardContent>
            </Card>
          )}

          <Card className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border-white/10 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
              <Layers className="h-24 w-24" />
            </div>
            <CardHeader className="pb-2">
              <CardDescription className="text-emerald-400">
                Passive Income
              </CardDescription>
              <CardTitle className="text-3xl font-black text-white/90">
                {periodSummary.passive.toLocaleString()}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground italic">
                {pct(periodSummary.passive, periodSummary.total)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── Charts ─── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {viewMode === "monthly" ? (
          <>
            {/* Income Source Split (Salary vs Passive) */}
            <Card className="md:col-span-1">
              <CardHeader>
                <CardTitle>Income Source Split</CardTitle>
                <CardDescription>
                  Contribution of Salary vs Passive Income
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Salary", value: monthlySummary.salary },
                        {
                          name: "Passive Income",
                          value: monthlySummary.passive,
                        },
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, percent }) =>
                        `${name} ${((percent || 0) * 100).toFixed(0)}%`
                      }
                    >
                      <Cell key="salary" fill={TYPE_COLORS["Salary"]} />
                      <Cell
                        key="passive"
                        fill={TYPE_COLORS["Passive Income"]}
                      />
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: any) => val?.toLocaleString()}
                    />
                    <Legend wrapperStyle={LEGEND_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Passive Income Breakdown */}
            <Card className="md:col-span-1">
              <CardHeader>
                <CardTitle>Passive Income Breakdown</CardTitle>
                <CardDescription>
                  Detailed distribution of investment earnings
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={Object.entries(monthlySummary.passiveBreakdown).map(
                        ([name, value]) => ({ name, value })
                      )}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, percent }) =>
                        `${name} ${((percent || 0) * 100).toFixed(0)}%`
                      }
                    >
                      {Object.entries(monthlySummary.passiveBreakdown).map(
                        ([name], index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={PASSIVE_COLORS[name] || "#64748b"}
                          />
                        )
                      )}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: any) => val?.toLocaleString()}
                    />
                    <Legend wrapperStyle={LEGEND_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            {/* Row 1: 3-Way Income Split Pie + Passive Breakdown Pie */}
            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>
                    {viewMode === "full" ? "Full" : "FY"} Income Split
                  </CardTitle>
                  <CardDescription>
                    Janitha Salary vs Vindya Salary vs Passive Income (
                    {periodLabel})
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={threeWayPieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={85}
                        paddingAngle={5}
                        dataKey="value"
                        label={({ name, percent }) =>
                          `${name} ${((percent || 0) * 100).toFixed(0)}%`
                        }
                      >
                        {threeWayPieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(val: any) => val?.toLocaleString()}
                      />
                      <Legend wrapperStyle={LEGEND_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>
                    {viewMode === "full" ? "Full" : "FY"} Passive Breakdown
                  </CardTitle>
                  <CardDescription>
                    Total distribution of passive income streams ({periodLabel})
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={Object.entries(
                          periodSummary.passiveBreakdown
                        ).map(([name, value]) => ({ name, value }))}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={85}
                        paddingAngle={5}
                        dataKey="value"
                        label={({ name, percent }) =>
                          `${name} ${((percent || 0) * 100).toFixed(0)}%`
                        }
                      >
                        {Object.entries(periodSummary.passiveBreakdown).map(
                          ([name], index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={PASSIVE_COLORS[name] || "#64748b"}
                            />
                          )
                        )}
                      </Pie>
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(val: any) => val?.toLocaleString()}
                      />
                      <Legend wrapperStyle={LEGEND_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Row 2: Monthly Overall Trend (3-Way Stacked Bar) */}
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>
                  {viewMode === "full"
                    ? "Historical Monthly Income Trend"
                    : "FY Monthly Overall Trend"}
                </CardTitle>
                <CardDescription>
                  Monthly income divided into Janitha Salary, Vindya Salary, and
                  Passive Income ({periodLabel})
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={periodChartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(255, 255, 255, 0.05)"
                    />
                    <XAxis
                      dataKey="month"
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      style={{ fontFamily: "'IBM Plex Mono', monospace" }}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `${(val / 1000).toFixed(0)}k`}
                      style={{ fontFamily: "'IBM Plex Mono', monospace" }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: any) => val?.toLocaleString()}
                    />
                    <Legend wrapperStyle={LEGEND_STYLE} />
                    {(filterUser === "Household" ||
                      filterUser === "Janitha") && (
                      <Bar
                        dataKey="Janitha Salary"
                        stackId="total"
                        fill={SPLIT_COLORS["Janitha Salary"]}
                      />
                    )}
                    {(filterUser === "Household" ||
                      filterUser === "Vindya") && (
                      <Bar
                        dataKey="Vindya Salary"
                        stackId="total"
                        fill={SPLIT_COLORS["Vindya Salary"]}
                      />
                    )}
                    <Bar
                      dataKey="Passive Income"
                      stackId="total"
                      fill={SPLIT_COLORS["Passive Income"]}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Row 3: Combined Passive Income Trend */}
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>
                  {viewMode === "full"
                    ? "Historical Passive Income Trend"
                    : "FY Passive Income Trend"}
                </CardTitle>
                <CardDescription>
                  Combined passive income streams per month ({periodLabel})
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={periodChartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(255, 255, 255, 0.05)"
                    />
                    <XAxis
                      dataKey="month"
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      style={{ fontFamily: "'IBM Plex Mono', monospace" }}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `${(val / 1000).toFixed(0)}k`}
                      style={{ fontFamily: "'IBM Plex Mono', monospace" }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: any) => val?.toLocaleString()}
                    />
                    <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
                    {activePassiveCategories.map((cat) => (
                      <Bar
                        key={cat}
                        dataKey={cat}
                        stackId="passive"
                        fill={PASSIVE_COLORS[cat] || "#64748b"}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Row 4: Per-Month View for Each Passive Income Category */}
            <div className="md:col-span-2 space-y-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight">
                  Passive Income — Per Month View
                </h2>
                <p className="text-sm text-muted-foreground">
                  Individual monthly performance for each passive income stream (
                  {periodLabel})
                </p>
              </div>

              {activePassiveCategories.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-muted-foreground italic">
                    No passive income records found for {periodLabel}.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {activePassiveCategories.map((cat) => {
                    const catTotal = periodSummary.passiveBreakdown[cat] || 0;
                    const catAvg = Math.round(catTotal / activeMonthCount);
                    const color = PASSIVE_COLORS[cat] || "#64748b";

                    return (
                      <Card key={cat}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-3 w-3 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <div>
                                <CardTitle className="text-base">
                                  {cat}
                                </CardTitle>
                                <CardDescription className="text-xs">
                                  Per-month earnings ({periodLabel})
                                </CardDescription>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-bold text-sm text-white/90">
                                {catTotal.toLocaleString()} LKR
                              </div>
                              <div className="font-mono text-[11px] text-muted-foreground">
                                Avg {catAvg.toLocaleString()} / mo
                              </div>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="h-[240px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={periodChartData}>
                              <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="rgba(255, 255, 255, 0.05)"
                              />
                              <XAxis
                                dataKey="month"
                                stroke="#64748b"
                                fontSize={10}
                                tickLine={false}
                                axisLine={false}
                                style={{
                                  fontFamily: "'IBM Plex Mono', monospace",
                                }}
                              />
                              <YAxis
                                stroke="#64748b"
                                fontSize={10}
                                tickLine={false}
                                axisLine={false}
                                tickFormatter={(val) =>
                                  val >= 1000
                                    ? `${(val / 1000).toFixed(0)}k`
                                    : `${val}`
                                }
                                style={{
                                  fontFamily: "'IBM Plex Mono', monospace",
                                }}
                              />
                              <Tooltip
                                cursor={{ fill: "rgba(255,255,255,0.04)" }}
                                contentStyle={TOOLTIP_STYLE}
                                formatter={(val: any) => [
                                  `${Number(val || 0).toLocaleString()} LKR`,
                                  cat,
                                ]}
                              />
                              <Bar
                                dataKey={cat}
                                fill={color}
                                radius={[4, 4, 0, 0]}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ─── Ledger Table ─── */}
      <Card>
        <CardHeader>
          <CardTitle>Income Ledger</CardTitle>
          <CardDescription>
            All recorded earnings for{" "}
            {filterUser === "Household" ? "all users" : filterUser} in{" "}
            {viewMode === "full"
              ? "all financial years"
              : `FY ${selectedYear}${viewMode === "monthly" ? ` (${selectedMonth})` : ""}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {viewMode === "full" && <TableHead>FY</TableHead>}
                {viewMode !== "monthly" && <TableHead>Month</TableHead>}
                <TableHead>User</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Amount (LKR)</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ledgerRecords.map((record) => (
                <TableRow key={record.id} className="group transition-colors">
                  {viewMode === "full" && (
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {record.financialYear}
                    </TableCell>
                  )}
                  {viewMode !== "monthly" && (
                    <TableCell className="font-semibold text-primary/80">
                      {record.month}
                    </TableCell>
                  )}
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <UserIcon className="h-3 w-3 text-muted-foreground" />
                      {record.user}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        record.type === "Salary"
                          ? "bg-indigo-500/10 text-indigo-400"
                          : "bg-emerald-500/10 text-emerald-400"
                      }`}
                    >
                      {record.type}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground italic">
                    {record.category || "-"}
                  </TableCell>
                  <TableCell className="text-right font-mono font-bold tracking-tighter">
                    {record.amount.toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive transition-colors"
                      onClick={() => deleteIncome(record.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {ledgerRecords.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={
                      viewMode === "full" ? 7 : viewMode === "fy" ? 6 : 5
                    }
                    className="text-center py-10 text-muted-foreground italic"
                  >
                    {viewMode === "monthly"
                      ? `No records found for ${selectedMonth}`
                      : viewMode === "fy"
                        ? "No income records found for this year."
                        : "No historical income records found."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
