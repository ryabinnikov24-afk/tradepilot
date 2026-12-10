
export type AccountType = 'personal' | 'funded' | 'evaluation'

export type TradeDirection = 'long' | 'short'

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
  liquidationBalance: number
  evaluationFeesPaid: number
  evaluationFeesRecovered: number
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