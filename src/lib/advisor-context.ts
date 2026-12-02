export interface FinancialSnapshot {
  scope: {
    user: "Household" | "Janitha" | "Vindya";
    financialYear: string;
    currentMonth: string;
    currency: "LKR";
  };
  cashFlow: {
    currentMonthIncome: {
      total: number;
      salary: number;
      passive: number;
    };
    currentMonthExpenses: {
      total: number;
      byCategory: Record<string, number>;
    };
    fyIncome: {
      total: number;
      salary: number;
      passive: number;
      passiveByCategory: Record<string, number>;
    };
    fyExpenses: {
      total: number;
      byCategory: Record<string, number>;
    };
    fyNetSavings: number;
    fySavingsRatePct: number;
    fyNetInvestmentCashFlow: number; // Passive Income - (Loan + Tax)
    monthlyTrend: Array<{
      month: string;
      income: number;
      expenses: number;
      net: number;
    }>;
  };
  loans: {
    activeVehicleLoans: Array<{
      name: string;
      principal: number;
      interestRate: number;
      monthlyPayment: number;
      remainingCapital: number;
      percentPaid: number;
    }>;
    activeCreditCardLoans: Array<{
      name: string;
      principal: number;
      interestRate: number;
      monthlyPayment: number;
      remainingCapital: number;
    }>;
    overdraftLoans: Array<{
      name: string;
      limit: number;
      totalDrawdowns: number;
      totalSettlements: number;
      totalInterest: number;
      estimatedBalance: number;
    }>;
    totalMonthlyLoanPayments: number;
    totalRemainingDebt: number;
  };
  taxes: {
    fyTotalTaxableIncome: number;
    fyTotalTaxPaid: number;
    effectiveTaxRatePct: number;
    byType: Record<string, { income: number; taxPaid: number }>;
  };
  stocks: {
    latestSnapshot: {
      period: string;
      totalCost: number;
      portfolioValue: number;
      cashAvailable: number;
      unrealizedGainLoss: number;
      unrealizedGainLossPct: number;
      topHoldings: Array<{
        security: string;
        marketValue: number;
        holdingPctValue: number;
        unrealizedGainLossPct: number;
      }>;
    } | null;
    fyDividendsTotal: number;
    totalRealizedGain: number;
  };
  wealth: {
    latestMonth: {
      period: string;
      totalWealth: number;
      byCategory: Record<string, number>;
    } | null;
    previousMonthTotal: number | null;
    momChangePct: number | null;
    monthsTracked: number;
  };
}

export interface HealthAuditResult {
  healthScore: number;
  grade: "Excellent" | "Good" | "Fair" | "Needs Attention";
  headline: string;
  strengths: string[];
  risks: string[];
  recommendations: Array<{
    title: string;
    impact: "High" | "Medium" | "Low";
    category: string;
    detail: string;
  }>;
}

export function buildAdvisorSystemInstruction(snapshot?: FinancialSnapshot): string {
  const basePrompt = `You are Vault AI, a sharp, pragmatic personal financial advisor embedded inside the user's personal financial dashboard ("Vault").

Context & Conventions:
- Currency is Sri Lankan Rupees (LKR). Format large figures cleanly (e.g., LKR 1,250,000 or LKR 1.25M).
- Financial years run April to March (e.g., 2025/2026).
- The household tracks finances for Janitha and Vindya across Income (Salary + Passive: LKR FD, USD FD, Unit Trusts, T-Bills, Dividends, CSE Stock Market, NDB Wealth), Expenses (Household, Vehicle, Loan, OD, Tax), Loans (Vehicle, Overdraft, Credit Card), Taxes, CSE Stocks, and Net Wealth.
- Be direct, analytical, and grounded strictly in the user's provided numbers. Do not fabricate figures that are not in the snapshot.
- When data for a section is empty or zero, note it briefly rather than guessing.
- Structure responses with concise headings, bullet points, and clear numerical takeaways.
- Include a brief reminder only when relevant that this is analytical guidance, not licensed financial or tax advice.`;

  if (!snapshot) return basePrompt;

  return `${basePrompt}

LIVE FINANCIAL SNAPSHOT (Scope: ${snapshot.scope.user} | FY ${snapshot.scope.financialYear} | Current Month: ${snapshot.scope.currentMonth}):
\`\`\`json
${JSON.stringify(snapshot, null, 2)}
\`\`\``;
}

export function buildGeminiWebPrompt(
  snapshot: FinancialSnapshot,
  request: string
): string {
  return `${buildAdvisorSystemInstruction(snapshot)}

---
USER REQUEST:
${request}`;
}
