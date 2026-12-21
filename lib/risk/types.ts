
export type AccountType = 'personal' | 'funded' | 'evaluation'

export type TradeDirection = 'long' | 'short'

export type DrawdownType = 'intraday' | 'end_of_day' | 'static'

export interface InstrumentSpec {
  id: string
  symbol: string
  pointValue: number
  tickSize: number
  tickValue: number
}

export interface CommissionProfile {
  commissionPerContractRoundTrip: number
  otherFeesPerContractRoundTrip: number
}

export interface AccountRiskSettings {
  maxRiskPerTrade: number | null
  dailyLossLimit: number | null
  maxTotalOpenRisk: number | null
  maxContracts: number | null
}

export interface AccountEconomicExposure {
  payoutProfitTarget: number | null
  payoutEligibilityBalance: number | null
  liquidationBalance: number | null
  personalCapitalFloor: number | null
  evaluationFeesPaid: number
  evaluationFeesRecovered: number
  drawdownType: DrawdownType | null
  initialDrawdownAllowance: number | null
  trailingDrawdownAmount: number | null
  highWaterMark: number | null
  drawdownLockTrigger: number | null
  lockedLiquidationBalance: number | null
  drawdownThresholdLocked: boolean
}

export interface AccountEquity {
  currentBalance: number
  currentEquity: number | null
}

export interface AccountInstrumentOperatingSettings {
  accountId: string
  instrumentId: string
  initialMargin: number | null
  maintenanceMargin: number | null
  intendedMaxContracts: number | null
}

export interface RiskCalculationInput {
  accountId: string
  accountType: AccountType
  direction: TradeDirection
  entryPrice: number
  stopPrice: number
  instrument: InstrumentSpec
  commission: CommissionProfile
  riskSettings: AccountRiskSettings
  existingOpenRisk: number
  dailyLossUsed: number
}

export interface RiskCalculationResult {
  isValid: boolean
  contracts: number
  riskPerContract: number
  totalRisk: number
  remainingRiskBudget: number
  rejectionReason: string | null
}
