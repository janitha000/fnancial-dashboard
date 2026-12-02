"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sparkles,
  Send,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Users,
  User as UserIcon,
  KeyRound,
  Loader2,
  Activity,
  Bot,
  Link2,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import { useIncome } from "@/context/IncomeContext";
import { useExpenses } from "@/context/ExpenseContext";
import { useLoan, getVehicleLoanMetrics } from "@/context/LoanContext";
import {
  useTax,
  FINANCIAL_YEAR_MONTHS,
  currentFinancialYear,
  currentFinancialMonth,
} from "@/context/TaxContext";
import { useStocks } from "@/context/StocksContext";
import { useWealth } from "@/context/WealthContext";
import {
  buildGeminiWebPrompt,
  type FinancialSnapshot,
  type HealthAuditResult,
} from "@/lib/advisor-context";

type FilterUser = "Household" | "Janitha" | "Vindya";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  isStreaming?: boolean;
}

const SUGGESTED_PROMPTS = [
  "Analyze my FY savings rate and biggest expense drivers.",
  "Should I prioritize paying down loans or investing more in stocks?",
  "How well does my passive income cover my loans and taxes?",
  "Review my stock portfolio concentration and wealth growth trend.",
];

export function FinancialAdvisor() {
  const { incomeRecords, isLoaded: incomeLoaded } = useIncome();
  const { getMonthlyExpenses, isLoaded: expenseLoaded } = useExpenses();
  const {
    vehicleLoans,
    overdraftLoans,
    creditCardLoans,
    isLoaded: loanLoaded,
  } = useLoan();
  const { taxRecords, availableYears, isLoaded: taxLoaded } = useTax();
  const {
    snapshots: stockSnapshots,
    dividends: stockDividends,
    realizedGains,
    isLoaded: stocksLoaded,
  } = useStocks();
  const { wealthMonths, isLoaded: wealthLoaded } = useWealth();

  const [selectedYear, setSelectedYear] = useState(currentFinancialYear());
  const [filterUser, setFilterUser] = useState<FilterUser>("Household");
  const currentMonth = currentFinancialMonth();

  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
  const [modelName, setModelName] = useState("gemini-4-hydrogen");

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Audit state
  const [audit, setAudit] = useState<HealthAuditResult | null>(null);
  const [auditModel, setAuditModel] = useState<string | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Gemini Web handoff feedback
  const [webNotice, setWebNotice] = useState<string | null>(null);
  const [copiedOnly, setCopiedOnly] = useState(false);

  const isLoaded =
    incomeLoaded &&
    expenseLoaded &&
    loanLoaded &&
    taxLoaded &&
    stocksLoaded &&
    wealthLoaded;

  useEffect(() => {
    fetch("/api/advisor")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setIsConfigured(Boolean(data.configured));
          if (data.model) setModelName(data.model);
        }
      })
      .catch(() => setIsConfigured(null));
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Build unified live financial snapshot from all 6 contexts
  const snapshot = useMemo<FinancialSnapshot | null>(() => {
    if (!isLoaded) return null;

    const getIncomeForMonth = (month: string) => {
      const records = incomeRecords.filter(
        (r) =>
          r.financialYear === selectedYear &&
          r.month === month &&
          (filterUser === "Household" || r.user === filterUser)
      );
      const salary = records
        .filter((r) => r.type === "Salary")
        .reduce((s, r) => s + r.amount, 0);
      const passive = records
        .filter((r) => r.type === "Passive Income")
        .reduce((s, r) => s + r.amount, 0);
      return { total: salary + passive, salary, passive };
    };

    const getExpensesForMonth = (month: string) => {
      let combined = getMonthlyExpenses(selectedYear, month);
      if (filterUser !== "Household") {
        combined = combined.filter((e) =>
          e.category === "Tax" ? e.description.includes(filterUser) : true
        );
      }
      const byCategory = combined.reduce(
        (acc, curr) => {
          acc[curr.category] = (acc[curr.category] || 0) + curr.amount;
          return acc;
        },
        {} as Record<string, number>
      );
      const total = combined.reduce((s, e) => s + e.amount, 0);
      return { total, byCategory };
    };

    const currentMonthIncome = getIncomeForMonth(currentMonth);
    const currentMonthExpenses = getExpensesForMonth(currentMonth);

    const monthlyTrend = FINANCIAL_YEAR_MONTHS.map((m) => {
      const inc = getIncomeForMonth(m);
      const exp = getExpensesForMonth(m);
      return {
        month: m,
        income: inc.total,
        expenses: exp.total,
        net: inc.total - exp.total,
      };
    });

    const fyIncomeRecords = incomeRecords.filter(
      (r) =>
        r.financialYear === selectedYear &&
        (filterUser === "Household" || r.user === filterUser)
    );
    const fySalary = fyIncomeRecords
      .filter((r) => r.type === "Salary")
      .reduce((s, r) => s + r.amount, 0);
    const fyPassive = fyIncomeRecords
      .filter((r) => r.type === "Passive Income")
      .reduce((s, r) => s + r.amount, 0);
    const passiveByCategory = fyIncomeRecords
      .filter((r) => r.type === "Passive Income")
      .reduce(
        (acc, r) => {
          const key = r.category || "Other";
          acc[key] = (acc[key] || 0) + r.amount;
          return acc;
        },
        {} as Record<string, number>
      );

    const fyExpensesByCategory: Record<string, number> = {};
    let fyExpensesTotal = 0;
    FINANCIAL_YEAR_MONTHS.forEach((m) => {
      const monthExp = getExpensesForMonth(m);
      fyExpensesTotal += monthExp.total;
      Object.entries(monthExp.byCategory).forEach(([cat, amt]) => {
        fyExpensesByCategory[cat] = (fyExpensesByCategory[cat] || 0) + amt;
      });
    });

    const fyIncomeTotal = fySalary + fyPassive;
    const fyNetSavings = fyIncomeTotal - fyExpensesTotal;
    const fySavingsRatePct =
      fyIncomeTotal > 0 ? (fyNetSavings / fyIncomeTotal) * 100 : 0;
    const fyLoanAndTax =
      (fyExpensesByCategory["Loan"] || 0) + (fyExpensesByCategory["Tax"] || 0);

    // Loans
    const activeVehicleLoans = vehicleLoans
      .filter((l) => !l.settled)
      .map((l) => {
        const m = getVehicleLoanMetrics(l);
        return {
          name: l.name,
          principal: l.amount,
          interestRate: l.interestRate,
          monthlyPayment: l.monthlyPayment,
          remainingCapital: Math.round(m.remainingCapital),
          percentPaid: Number(m.percentPaid.toFixed(1)),
        };
      });

    const activeCreditCardLoans = creditCardLoans
      .filter((l) => !l.settled)
      .map((l) => {
        const m = getVehicleLoanMetrics(l);
        return {
          name: l.name,
          principal: l.amount,
          interestRate: l.interestRate,
          monthlyPayment: l.monthlyPayment,
          remainingCapital: Math.round(m.remainingCapital),
        };
      });

    const odSummaries = overdraftLoans.map((od) => {
      const totalDrawdowns = od.drawdowns.reduce((s, d) => s + d.amount, 0);
      const totalSettlements = od.settlements.reduce((s, d) => s + d.amount, 0);
      const totalInterest = od.interestAccruals.reduce((s, d) => s + d.amount, 0);
      return {
        name: od.name,
        limit: od.overdraftLimit,
        totalDrawdowns,
        totalSettlements,
        totalInterest,
        estimatedBalance: Math.max(
          0,
          totalDrawdowns + totalInterest - totalSettlements
        ),
      };
    });

    const totalMonthlyLoanPayments =
      activeVehicleLoans.reduce((s, l) => s + l.monthlyPayment, 0) +
      activeCreditCardLoans.reduce((s, l) => s + l.monthlyPayment, 0);

    const totalRemainingDebt =
      activeVehicleLoans.reduce((s, l) => s + l.remainingCapital, 0) +
      activeCreditCardLoans.reduce((s, l) => s + l.remainingCapital, 0) +
      odSummaries.reduce((s, od) => s + od.estimatedBalance, 0);

    // Taxes
    const fyTaxes = taxRecords.filter(
      (t) =>
        t.financialYear === selectedYear &&
        (filterUser === "Household" || t.user === filterUser)
    );
    const fyTotalTaxableIncome = fyTaxes.reduce((s, t) => s + t.totalIncome, 0);
    const fyTotalTaxPaid = fyTaxes.reduce((s, t) => s + t.taxPaid, 0);
    const taxByType = fyTaxes.reduce(
      (acc, t) => {
        const key = t.passiveCategory
          ? `${t.incomeType} (${t.passiveCategory})`
          : t.incomeType;
        if (!acc[key]) acc[key] = { income: 0, taxPaid: 0 };
        acc[key].income += t.totalIncome;
        acc[key].taxPaid += t.taxPaid;
        return acc;
      },
      {} as Record<string, { income: number; taxPaid: number }>
    );

    // Stocks
    const latestStock =
      stockSnapshots.length > 0
        ? stockSnapshots[stockSnapshots.length - 1]
        : null;
    const latestSnapshotSummary = latestStock
      ? {
          period: `${latestStock.financialYear} ${latestStock.month}`,
          totalCost: latestStock.totalCost,
          portfolioValue: latestStock.portfolioValue,
          cashAvailable: latestStock.cashAvailable ?? 0,
          unrealizedGainLoss: latestStock.portfolioValue - latestStock.totalCost,
          unrealizedGainLossPct:
            latestStock.totalCost > 0
              ? Number(
                  (
                    ((latestStock.portfolioValue - latestStock.totalCost) /
                      latestStock.totalCost) *
                    100
                  ).toFixed(2)
                )
              : 0,
          topHoldings: [...latestStock.holdings]
            .sort((a, b) => b.marketValue - a.marketValue)
            .slice(0, 8)
            .map((h) => ({
              security: h.security,
              marketValue: h.marketValue,
              holdingPctValue: h.holdingPctValue,
              unrealizedGainLossPct: h.unrealizedGainLossPct,
            })),
        }
      : null;

    const fyDividendsTotal = stockDividends
      .filter((d) => d.financialYear === selectedYear)
      .reduce((s, d) => s + d.amount, 0);
    const totalRealizedGain = realizedGains.reduce(
      (s, g) => s + (g.sellAmount - g.buyAmount),
      0
    );

    // Wealth
    const latestWealth =
      wealthMonths.length > 0 ? wealthMonths[wealthMonths.length - 1] : null;
    const prevWealth =
      wealthMonths.length > 1 ? wealthMonths[wealthMonths.length - 2] : null;

    const latestWealthTotal = latestWealth
      ? latestWealth.records.reduce((s, r) => s + r.amount, 0)
      : 0;
    const prevWealthTotal = prevWealth
      ? prevWealth.records.reduce((s, r) => s + r.amount, 0)
      : null;
    const wealthByCategory = latestWealth
      ? latestWealth.records.reduce(
          (acc, r) => {
            acc[r.category] = (acc[r.category] || 0) + r.amount;
            return acc;
          },
          {} as Record<string, number>
        )
      : {};

    return {
      scope: {
        user: filterUser,
        financialYear: selectedYear,
        currentMonth,
        currency: "LKR",
      },
      cashFlow: {
        currentMonthIncome,
        currentMonthExpenses,
        fyIncome: {
          total: fyIncomeTotal,
          salary: fySalary,
          passive: fyPassive,
          passiveByCategory,
        },
        fyExpenses: {
          total: fyExpensesTotal,
          byCategory: fyExpensesByCategory,
        },
        fyNetSavings,
        fySavingsRatePct: Number(fySavingsRatePct.toFixed(1)),
        fyNetInvestmentCashFlow: fyPassive - fyLoanAndTax,
        monthlyTrend,
      },
      loans: {
        activeVehicleLoans,
        activeCreditCardLoans,
        overdraftLoans: odSummaries,
        totalMonthlyLoanPayments,
        totalRemainingDebt,
      },
      taxes: {
        fyTotalTaxableIncome,
        fyTotalTaxPaid,
        effectiveTaxRatePct:
          fyTotalTaxableIncome > 0
            ? Number(((fyTotalTaxPaid / fyTotalTaxableIncome) * 100).toFixed(2))
            : 0,
        byType: taxByType,
      },
      stocks: {
        latestSnapshot: latestSnapshotSummary,
        fyDividendsTotal,
        totalRealizedGain,
      },
      wealth: {
        latestMonth: latestWealth
          ? {
              period: `${latestWealth.year} ${latestWealth.month}`,
              totalWealth: latestWealthTotal,
              byCategory: wealthByCategory,
            }
          : null,
        previousMonthTotal: prevWealthTotal,
        momChangePct:
          prevWealthTotal && prevWealthTotal > 0
            ? Number(
                (
                  ((latestWealthTotal - prevWealthTotal) / prevWealthTotal) *
                  100
                ).toFixed(2)
              )
            : null,
        monthsTracked: wealthMonths.length,
      },
    };
  }, [
    isLoaded,
    incomeRecords,
    getMonthlyExpenses,
    vehicleLoans,
    overdraftLoans,
    creditCardLoans,
    taxRecords,
    stockSnapshots,
    stockDividends,
    realizedGains,
    wealthMonths,
    selectedYear,
    filterUser,
    currentMonth,
  ]);

  const handleResetChat = () => {
    setMessages([]);
    setInteractionId(null);
    setChatError(null);
  };

  const handleOpenInGeminiWeb = async (requestText: string) => {
    if (!snapshot) return;
    const fullPrompt = buildGeminiWebPrompt(snapshot, requestText);

    let copied = false;
    try {
      await navigator.clipboard.writeText(fullPrompt);
      copied = true;
    } catch {
      copied = false;
    }

    const encoded = encodeURIComponent(fullPrompt);
    const url =
      encoded.length <= 6000
        ? `https://gemini.google.com/app?prompt=${encoded}`
        : "https://gemini.google.com/app";

    window.open(url, "_blank", "noopener,noreferrer");

    setWebNotice(
      copied
        ? "Opened Gemini Web in a new tab and copied your full financial prompt to the clipboard. Press Ctrl+V in Gemini if it doesn't auto-fill."
        : "Opened Gemini Web in a new tab. Use 'Copy Prompt' if Gemini doesn't auto-fill from the URL."
    );
  };

  const handleCopyPrompt = async (requestText: string) => {
    if (!snapshot) return;
    const fullPrompt = buildGeminiWebPrompt(snapshot, requestText);
    try {
      await navigator.clipboard.writeText(fullPrompt);
      setCopiedOnly(true);
      setTimeout(() => setCopiedOnly(false), 2500);
    } catch {
      setChatError("Unable to copy to clipboard in this browser.");
    }
  };

  const handleRunAudit = async () => {
    if (!snapshot || isAuditing) return;
    setIsAuditing(true);
    setAuditError(null);

    try {
      const res = await fetch("/api/advisor/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === "MISSING_API_KEY") setIsConfigured(false);
        throw new Error(data.error || "Failed to generate financial audit");
      }

      setAudit(data.audit);
      if (data.model) {
        setAuditModel(data.model);
        setModelName(data.model);
      }
      setIsConfigured(true);
    } catch (err) {
      setAuditError(
        err instanceof Error ? err.message : "Unable to run financial audit"
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleSendMessage = async (overrideMessage?: string) => {
    const text = (overrideMessage ?? input).trim();
    if (!text || isSending || !snapshot) return;

    setChatError(null);
    setInput("");
    setIsSending(true);

    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: text },
      { id: assistantMsgId, role: "assistant", content: "", isStreaming: true },
    ]);

    try {
      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          previousInteractionId: interactionId,
          snapshot,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (errData.code === "MISSING_API_KEY") setIsConfigured(false);
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      setIsConfigured(true);

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Streaming response unavailable");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const chunk of lines) {
          const dataLine = chunk
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;

          const payload = JSON.parse(dataLine.slice(6));
          if (payload.type === "meta") {
            if (payload.interactionId) setInteractionId(payload.interactionId);
            if (payload.model) {
              setModelName(payload.model);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, model: payload.model } : m
                )
              );
            }
          } else if (payload.type === "delta" && payload.text) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: m.content + payload.text }
                  : m
              )
            );
          } else if (payload.type === "done") {
            if (payload.interactionId) setInteractionId(payload.interactionId);
            if (payload.model) {
              setModelName(payload.model);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, model: payload.model } : m
                )
              );
            }
          } else if (payload.type === "error") {
            throw new Error(payload.message || "Streaming error");
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId ? { ...m, isStreaming: false } : m
        )
      );
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to get response";
      setChatError(errMsg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
    } finally {
      setIsSending(false);
    }
  };

  if (!isLoaded) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center space-y-4">
        <div className="w-8 h-8 border-4 border-[#38bdf8] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-[#94a3b8] animate-pulse">
          Aggregating financial nodes for Vault AI...
        </p>
      </div>
    );
  }

  const scoreColor =
    (audit?.healthScore ?? 0) >= 80
      ? "text-[#22c55e]"
      : (audit?.healthScore ?? 0) >= 60
      ? "text-[#38bdf8]"
      : (audit?.healthScore ?? 0) >= 40
      ? "text-[#eab308]"
      : "text-[#ef4444]";

  const impactStyles: Record<string, string> = {
    High: "bg-[#ef4444]/15 text-[#ef4444] border-[#ef4444]/30",
    Medium: "bg-[#eab308]/15 text-[#eab308] border-[#eab308]/30",
    Low: "bg-[#38bdf8]/15 text-[#38bdf8] border-[#38bdf8]/30",
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      {/* ─── Header ─── */}
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#f1f5f9]">
              AI Financial Advisor
            </h1>
            <Badge className="bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/30 font-mono text-[11px] font-medium">
              <Sparkles className="h-3 w-3 mr-1" />
              {modelName}
            </Badge>
          </div>
          <p className="text-sm text-[#94a3b8]">
            Grounded insights and multi-turn guidance powered by the Gemini
            Interactions API across your live Vault data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-[#1c2026] p-1 rounded-[8px] border border-[rgba(255,255,255,0.07)]">
            {(["Household", "Janitha", "Vindya"] as FilterUser[]).map((u) => (
              <Button
                key={u}
                variant={filterUser === u ? "default" : "ghost"}
                onClick={() => {
                  setFilterUser(u);
                  setAudit(null);
                  handleResetChat();
                }}
                size="sm"
                className="h-7 gap-1.5 rounded-[6px] text-xs"
              >
                {u === "Household" ? (
                  <Users className="h-3.5 w-3.5" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5" />
                )}
                {u}
              </Button>
            ))}
          </div>

          <Select
            value={selectedYear}
            onValueChange={(v) => {
              if (v) {
                setSelectedYear(v);
                setAudit(null);
                setAuditModel(null);
                handleResetChat();
              }
            }}
          >
            <SelectTrigger className="w-[130px] h-9 bg-[#1c2026] border-[rgba(255,255,255,0.07)] font-mono text-xs font-medium text-[#f1f5f9]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#242932] border-[rgba(255,255,255,0.07)] text-[#f1f5f9]">
              {availableYears.map((y) => (
                <SelectItem key={y} value={y}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ─── Missing API Key Banner ─── */}
      {isConfigured === false && (
        <Card className="bg-[#eab308]/10 border-[#eab308]/30 rounded-[10px] shadow-none">
          <CardContent className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-4">
            <KeyRound className="h-5 w-5 text-[#eab308] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-sm text-[#f1f5f9] space-y-1">
              <p className="font-medium">
                Gemini API key not configured yet
              </p>
              <p className="text-xs text-[#cbd5e1]">
                Add{" "}
                <code className="px-1.5 py-0.5 rounded bg-[#14171c] font-mono text-[#38bdf8]">
                  GEMINI_API_KEY=your_api_key
                </code>{" "}
                to{" "}
                <code className="px-1.5 py-0.5 rounded bg-[#14171c] font-mono">
                  .env.local
                </code>{" "}
                and restart the Next.js server to activate live AI analysis.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ─── Live Context Strip ─── */}
      {snapshot && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              label: `FY Income`,
              value: snapshot.cashFlow.fyIncome.total.toLocaleString(),
              accent: "text-[#38bdf8]",
            },
            {
              label: `FY Expenses`,
              value: snapshot.cashFlow.fyExpenses.total.toLocaleString(),
              accent: "text-[#ef4444]",
            },
            {
              label: `Savings Rate`,
              value: `${snapshot.cashFlow.fySavingsRatePct.toFixed(1)}%`,
              accent:
                snapshot.cashFlow.fySavingsRatePct >= 0
                  ? "text-[#22c55e]"
                  : "text-[#ef4444]",
            },
            {
              label: `Remaining Debt`,
              value: snapshot.loans.totalRemainingDebt.toLocaleString(),
              accent: "text-[#eab308]",
            },
            {
              label: `Stock Portfolio`,
              value: snapshot.stocks.latestSnapshot
                ? snapshot.stocks.latestSnapshot.portfolioValue.toLocaleString()
                : "—",
              accent: "text-[#38bdf8]",
            },
            {
              label: `Latest Wealth`,
              value: snapshot.wealth.latestMonth
                ? snapshot.wealth.latestMonth.totalWealth.toLocaleString()
                : "—",
              accent: "text-[#22c55e]",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-[#1c2026] border border-[rgba(255,255,255,0.07)] rounded-[8px] px-3.5 py-2.5"
            >
              <p className="text-[11px] text-[#94a3b8] uppercase tracking-wider">
                {item.label}
              </p>
              <p
                className={`text-sm font-semibold font-mono [font-feature-settings:'tnum'] mt-0.5 ${item.accent}`}
              >
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* ─── Gemini Web Handoff Notice ─── */}
      {webNotice && (
        <div className="flex items-center justify-between gap-3 rounded-[8px] bg-[#38bdf8]/10 border border-[#38bdf8]/30 px-4 py-3 text-xs text-[#bae6fd]">
          <div className="flex items-center gap-2">
            <ExternalLink className="h-4 w-4 text-[#38bdf8] shrink-0" />
            <span>{webNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setWebNotice(null)}
            className="text-[#94a3b8] hover:text-[#f1f5f9] shrink-0 text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ─── Structured Financial Health Audit ─── */}
      <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base text-[#f1f5f9]">
              <Activity className="h-4 w-4 text-[#38bdf8]" /> Executive Financial
              Health Audit
            </CardTitle>
            <CardDescription className="text-xs text-[#94a3b8]">
              Generates a structured JSON scorecard with strengths, risks, and
              prioritized actions for {filterUser} ({selectedYear}).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                handleOpenInGeminiWeb(
                  `Perform a comprehensive executive financial health audit for ${filterUser} in FY ${selectedYear}. Include: (1) an overall Financial Health Score out of 100 and grade, (2) a crisp executive summary, (3) top 3 data-backed strengths, (4) top 3 risks or watchpoints, and (5) 3 prioritized action items with High/Medium/Low impact ratings.`
                )
              }
              disabled={!snapshot}
              className="border-[rgba(255,255,255,0.12)] bg-[#14171c] hover:bg-[#242932] text-[#e2e8f0] gap-1.5"
              size="sm"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#38bdf8]" />
              Open in Gemini Web
            </Button>
            <Button
              onClick={handleRunAudit}
              disabled={isAuditing || !snapshot}
              className="bg-[#38bdf8] hover:bg-[#38bdf8]/90 text-[#0f172a] font-medium gap-2"
              size="sm"
            >
              {isAuditing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Auditing...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />{" "}
                  {audit ? "Refresh Audit" : "Run AI Health Audit"}
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        {auditError && (
          <CardContent className="pt-0">
            <div className="rounded-[8px] bg-[#ef4444]/10 border border-[#ef4444]/30 px-4 py-3 text-xs text-[#fca5a5]">
              {auditError}
            </div>
          </CardContent>
        )}

        {audit && (
          <CardContent className="space-y-5 pt-2">
            {/* Score + Headline */}
            <div className="flex flex-col md:flex-row items-start md:items-center gap-5 p-4 rounded-[8px] bg-[#14171c] border border-[rgba(255,255,255,0.07)]">
              <div className="flex items-baseline gap-2 shrink-0">
                <span
                  className={`text-4xl font-bold font-mono [font-feature-settings:'tnum'] ${scoreColor}`}
                >
                  {Math.round(audit.healthScore)}
                </span>
                <span className="text-xs text-[#64748b] font-mono">/ 100</span>
              </div>
              <div className="space-y-1 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-[rgba(255,255,255,0.12)] text-[#f1f5f9] text-xs"
                  >
                    <ShieldCheck className="h-3 w-3 mr-1 text-[#38bdf8]" />
                    {audit.grade}
                  </Badge>
                  {auditModel && (
                    <Badge
                      variant="outline"
                      className="border-[#38bdf8]/25 bg-[#38bdf8]/10 text-[#7dd3fc] font-mono text-[10px]"
                    >
                      <Sparkles className="h-2.5 w-2.5 mr-1" />
                      {auditModel}
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-[#e2e8f0] leading-relaxed">
                  {audit.headline}
                </p>
              </div>
            </div>

            {/* Strengths & Risks */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-[8px] bg-[#14171c] border border-[rgba(255,255,255,0.07)] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#22c55e] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Key Strengths
                </h3>
                <ul className="space-y-2">
                  {audit.strengths.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-[#cbd5e1] leading-relaxed flex items-start gap-2"
                    >
                      <span className="text-[#22c55e] mt-0.5">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[8px] bg-[#14171c] border border-[rgba(255,255,255,0.07)] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#eab308] flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Risks & Watchpoints
                </h3>
                <ul className="space-y-2">
                  {audit.risks.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-[#cbd5e1] leading-relaxed flex items-start gap-2"
                    >
                      <span className="text-[#eab308] mt-0.5">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Recommendations */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94a3b8]">
                Prioritized Action Plan
              </h3>
              <div className="grid md:grid-cols-3 gap-3">
                {audit.recommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="rounded-[8px] bg-[#14171c] border border-[rgba(255,255,255,0.07)] p-4 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-[#94a3b8]">
                          {rec.category}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            impactStyles[rec.impact] || impactStyles.Medium
                          }`}
                        >
                          {rec.impact} Impact
                        </Badge>
                      </div>
                      <p className="text-sm font-medium text-[#f1f5f9]">
                        {rec.title}
                      </p>
                      <p className="text-xs text-[#94a3b8] leading-relaxed">
                        {rec.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleSendMessage(
                          `Walk me through a concrete step-by-step plan for this recommendation: "${rec.title}" (${rec.detail})`
                        )
                      }
                      className="text-xs text-[#38bdf8] hover:text-[#7dd3fc] flex items-center gap-1 pt-2 transition-colors"
                    >
                      Explore in chat <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* ─── Streaming Stateful Advisor Chat ─── */}
      <Card className="bg-[#1c2026] border-[rgba(255,255,255,0.07)] rounded-[10px] shadow-none flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between border-b border-[rgba(255,255,255,0.07)] pb-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base text-[#f1f5f9]">
              <Bot className="h-4 w-4 text-[#38bdf8]" /> Ask Vault AI
            </CardTitle>
            <CardDescription className="text-xs text-[#94a3b8]">
              Ask follow-up questions about cash flow, loans, taxes, stocks, or
              wealth targets.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {interactionId && (
              <Badge
                variant="outline"
                className="border-[#22c55e]/30 bg-[#22c55e]/10 text-[#22c55e] text-[11px] font-mono hidden sm:inline-flex"
              >
                <Link2 className="h-3 w-3 mr-1" /> Stateful Session
              </Badge>
            )}
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetChat}
                disabled={isSending}
                className="h-8 text-xs text-[#94a3b8] hover:text-[#f1f5f9] gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> New Chat
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4 md:p-6 space-y-4">
          {/* Messages or Empty State */}
          {messages.length === 0 ? (
            <div className="py-8 space-y-5 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#38bdf8]/10 border border-[#38bdf8]/20">
                <Sparkles className="h-5 w-5 text-[#38bdf8]" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="text-sm font-medium text-[#f1f5f9]">
                  Start a conversation grounded in your {selectedYear} finances
                </p>
                <p className="text-xs text-[#94a3b8]">
                  Gemini remembers context across turns via server-side
                  Interactions state.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto pt-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleSendMessage(prompt)}
                    className="text-left text-xs text-[#cbd5e1] bg-[#14171c] hover:bg-[#242932] border border-[rgba(255,255,255,0.07)] hover:border-[#38bdf8]/40 rounded-[8px] p-3 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-h-[480px] overflow-y-auto pr-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-[10px] px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[#38bdf8]/15 border border-[#38bdf8]/30 text-[#f1f5f9] whitespace-pre-wrap"
                        : "bg-[#14171c] border border-[rgba(255,255,255,0.07)] text-[#e2e8f0]"
                    }`}
                  >
                    <div className="whitespace-pre-wrap">
                      {msg.content || (
                        <span className="inline-flex items-center gap-2 text-xs text-[#94a3b8]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#38bdf8]" />
                          Analyzing your financial data...
                        </span>
                      )}
                      {msg.isStreaming && msg.content && (
                        <span className="inline-block w-1.5 h-4 ml-1 bg-[#38bdf8] animate-pulse align-middle" />
                      )}
                    </div>
                    {msg.role === "assistant" && msg.model && (
                      <div className="mt-2.5 pt-2 border-t border-[rgba(255,255,255,0.06)] flex items-center gap-1.5 text-[10px] font-mono text-[#64748b]">
                        <Sparkles className="h-2.5 w-2.5 text-[#38bdf8]/70" />
                        <span>{msg.model}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          )}

          {chatError && (
            <div className="rounded-[8px] bg-[#ef4444]/10 border border-[#ef4444]/30 px-4 py-3 text-xs text-[#fca5a5]">
              {chatError}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="space-y-2.5 pt-2 border-t border-[rgba(255,255,255,0.07)]"
          >
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={`Ask about ${filterUser}'s ${selectedYear} cash flow, loans, taxes, stocks, or wealth...`}
                rows={2}
                disabled={isSending}
                className="flex-1 resize-none rounded-[8px] bg-[#14171c] border border-[rgba(255,255,255,0.1)] px-3.5 py-2.5 text-sm text-[#f1f5f9] placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]/60 disabled:opacity-50"
              />
              <Button
                type="submit"
                disabled={isSending || !input.trim()}
                className="h-[60px] px-4 bg-[#38bdf8] hover:bg-[#38bdf8]/90 text-[#0f172a] font-medium"
                title="Send via Gemini API"
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#64748b]">
                Save API quota by launching your question + live financial snapshot directly in Gemini Web.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!snapshot}
                  onClick={() =>
                    handleCopyPrompt(
                      input.trim() ||
                        `Analyze my ${selectedYear} financial position across income, expenses, loans, taxes, stocks, and wealth, and give me your top actionable recommendations.`
                    )
                  }
                  className="h-7 text-xs text-[#94a3b8] hover:text-[#f1f5f9] gap-1.5"
                >
                  {copiedOnly ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#22c55e]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Full Prompt
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!snapshot}
                  onClick={() =>
                    handleOpenInGeminiWeb(
                      input.trim() ||
                        `Analyze my ${selectedYear} financial position across income, expenses, loans, taxes, stocks, and wealth, and give me your top actionable recommendations.`
                    )
                  }
                  className="h-7 text-xs border-[rgba(255,255,255,0.12)] bg-[#14171c] hover:bg-[#242932] text-[#e2e8f0] gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#38bdf8]" />
                  Open in Gemini Web
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
