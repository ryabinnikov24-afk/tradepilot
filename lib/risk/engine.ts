
import type {
  RiskCalculationInput,
  RiskCalculationResult,
} from './types.ts'

export function calculateRisk(
  input: RiskCalculationInput,
): RiskCalculationResult {
  const reject = (reason: string): RiskCalculationResult => ({
    isValid: false,
    contracts: 0,
    riskPerContract: 0,
    totalRisk: 0,
    remainingRiskBudget: 0,
    rejectionReason: reason,
  })

  const {
    accountId,
    accountType,
    direction,
    entryPrice,
    stopPrice,
    instrument,
    commission,
    riskSettings,
    existingOpenRisk,
    dailyLossUsed,
  } = input

  if (!accountId.trim()) {
    return reject('Account ID is required.')
  }

  if (!['personal', 'funded', 'evaluation'].includes(accountType)) {
    return reject('Account type is invalid.')
  }

  if (!['long', 'short'].includes(direction)) {
    return reject('Trade direction is invalid.')
  }

  const numericInputs = [
    entryPrice,
    stopPrice,
    instrument.pointValue,
    instrument.tickSize,
    instrument.tickValue,
    commission.commissionPerContractRoundTrip,
    commission.otherFeesPerContractRoundTrip,
    existingOpenRisk,
    dailyLossUsed,
  ]

  if (!numericInputs.every(Number.isFinite)) {
    return reject('All numeric inputs must be finite numbers.')
  }

  if (
    entryPrice <= 0 ||
    stopPrice <= 0 ||
    instrument.pointValue <= 0 ||
    instrument.tickSize <= 0 ||
    instrument.tickValue <= 0
  ) {
    return reject('Prices and instrument specifications must be positive.')
  }

  if (
    Math.abs(
      instrument.pointValue * instrument.tickSize -
      instrument.tickValue,
    ) > 0.000001
  ) {
    return reject('Instrument tick value is inconsistent.')
  }

  if (direction === 'long' && stopPrice >= entryPrice) {
    return reject('For a long trade, the stop must be below entry.')
  }

  if (direction === 'short' && stopPrice <= entryPrice) {
    return reject('For a short trade, the stop must be above entry.')
  }

  const entryTicks = entryPrice / instrument.tickSize
  const stopTicks = stopPrice / instrument.tickSize

  if (
    Math.abs(entryTicks - Math.round(entryTicks)) > 0.000001 ||
    Math.abs(stopTicks - Math.round(stopTicks)) > 0.000001
  ) {
    return reject('Entry and stop prices must align with the instrument tick size.')
  }

  if (
    commission.commissionPerContractRoundTrip < 0 ||
    commission.otherFeesPerContractRoundTrip < 0
  ) {
    return reject('Commission and fees cannot be negative.')
  }

  if (existingOpenRisk < 0 || dailyLossUsed < 0) {
    return reject('Existing risk and daily loss cannot be negative.')
  }

  const riskSettingsValues = [
    riskSettings.maxRiskPerTrade,
    riskSettings.dailyLossLimit,
    riskSettings.maxTotalOpenRisk,
  ]

  if (
    riskSettingsValues.some(
      (value) =>
        value !== null &&
        value !== undefined &&
        (!Number.isFinite(value) || value < 0),
    )
  ) {
    return reject('A monetary risk limit is invalid.')
  }

  const { maxContracts } = riskSettings

  if (
    maxContracts !== null &&
    maxContracts !== undefined &&
    (!Number.isInteger(maxContracts) || maxContracts <= 0)
  ) {
    return reject('Maximum contracts must be a positive integer.')
  }

  const riskPerContract =
    Math.round(
      Math.abs(entryTicks - stopTicks),
    ) * instrument.tickValue +
    commission.commissionPerContractRoundTrip +
    commission.otherFeesPerContractRoundTrip

  if (!Number.isFinite(riskPerContract) || riskPerContract <= 0) {
    return reject('Risk per contract must be greater than zero.')
  }

  const availableBudgets: number[] = []

  const {
    maxRiskPerTrade,
    dailyLossLimit,
    maxTotalOpenRisk,
  } = riskSettings

  if (maxRiskPerTrade != null) {
    availableBudgets.push(maxRiskPerTrade)
  }

  if (dailyLossLimit != null) {
    availableBudgets.push(dailyLossLimit - dailyLossUsed)
  }

  if (maxTotalOpenRisk != null) {
    availableBudgets.push(maxTotalOpenRisk - existingOpenRisk)
  }

  if (availableBudgets.length === 0) {
    return reject('At least one monetary risk limit must be configured.')
  }

  const remainingRiskBudget = Math.max(
    0,
    Math.min(...availableBudgets),
  )

  const riskBasedContracts = Math.floor(
    remainingRiskBudget / riskPerContract,
  )

  const contracts =
    maxContracts == null
      ? riskBasedContracts
      : Math.min(riskBasedContracts, maxContracts)
  if (!Number.isSafeInteger(contracts)) {
    return reject(
      'Calculated contract quantity exceeds the safe integer limit.',
    )
  }

  if (contracts < 1) {
    return reject('Available risk budget is insufficient for one contract.')
  }

  const totalRisk = contracts * riskPerContract

  return {
    isValid: true,
    contracts,
    riskPerContract,
    totalRisk,
    remainingRiskBudget,
    rejectionReason: null,
  }
}
