
import type {
  AccountEconomicExposure,
  AccountEquity,
  AccountInstrumentOperatingSettings,
  AccountRiskSettings,
  AccountType,
  InstrumentSpec,
} from './types'

export type OperationalStatus = 'viable' | 'not_viable' | 'undetermined'

export interface EconomicExposureResult {
  accountType: AccountType
  economicExposure: number | null
  remainingDrawdownBuffer: number | null
  brokerLiquidationBuffer: number | null
  aggregateInitialMargin: number | null
  aggregateMaintenanceMargin: number | null
  payoutRemaining: number | null
  operationalStatus: OperationalStatus
  reasons: string[]
}

export interface IntendedPosition {
  instrumentId: string
  contracts: number
}

export interface EconomicExposureInput {
  accountId: string
  accountType: AccountType
  economicExposure: AccountEconomicExposure
  equity: AccountEquity
  riskSettings: AccountRiskSettings
  availableMargin: number | null
  instruments: InstrumentSpec[]
  operatingSettings: AccountInstrumentOperatingSettings[]
  intendedPortfolio: IntendedPosition[]
}

function undeterminedResult(
  accountType: AccountType,
  reasons: string[],
): EconomicExposureResult {
  return {
    accountType,
    economicExposure: null,
    remainingDrawdownBuffer: null,
    brokerLiquidationBuffer: null,
    aggregateInitialMargin: null,
    aggregateMaintenanceMargin: null,
    payoutRemaining: null,
    operationalStatus: 'undetermined',
    reasons,
  }
}

const FUNDED_OPERATIONAL_STATUS_REASON =
  'Funded-account operational viability assessment is not implemented.'

function calculateFundedExposure(
  input: EconomicExposureInput,
): EconomicExposureResult {
  const { currentEquity } = input.equity
  const { liquidationBalance, payoutEligibilityBalance } =
    input.economicExposure

  const hasValidCurrentEquity =
    currentEquity !== null && Number.isFinite(currentEquity)

  const hasValidLiquidationBalance =
    liquidationBalance !== null &&
    Number.isFinite(liquidationBalance) &&
    liquidationBalance >= 0

  const hasValidPayoutEligibilityBalance =
    payoutEligibilityBalance !== null &&
    Number.isFinite(payoutEligibilityBalance)

  const reasons: string[] = []

  if (!hasValidCurrentEquity) {
    reasons.push('Current equity is required and must be finite.')
  }

  if (!hasValidLiquidationBalance) {
    reasons.push(
      'Broker liquidation threshold must be a valid, non-negative amount.',
    )
  }

  const economicExposure =
    hasValidCurrentEquity && hasValidLiquidationBalance
      ? Math.max(0, currentEquity - liquidationBalance)
      : null

  const payoutRemaining =
    hasValidCurrentEquity && hasValidPayoutEligibilityBalance
      ? Math.max(0, payoutEligibilityBalance - currentEquity)
      : null

  reasons.push(FUNDED_OPERATIONAL_STATUS_REASON)

  return {
    accountType: 'funded',
    economicExposure,
    remainingDrawdownBuffer: economicExposure,
    brokerLiquidationBuffer: null,
    aggregateInitialMargin: null,
    aggregateMaintenanceMargin: null,
    payoutRemaining,
    operationalStatus: 'undetermined',
    reasons,
  }
}

export function calculateEconomicExposure(
  input: EconomicExposureInput,
): EconomicExposureResult {
  if (input.accountType === 'funded') {
    return calculateFundedExposure(input)
  }

  if (input.accountType !== 'personal') {
    return undeterminedResult(input.accountType, [
      `${input.accountType} account calculations are not implemented yet.`,
    ])
  }

  const { currentEquity } = input.equity
  const { personalCapitalFloor, liquidationBalance } =
    input.economicExposure

  const hasValidCurrentEquity =
    currentEquity !== null && Number.isFinite(currentEquity)

  const hasValidPersonalCapitalFloor =
  personalCapitalFloor !== null &&
  Number.isFinite(personalCapitalFloor) &&
  personalCapitalFloor >= 0

const economicExposure =
  hasValidCurrentEquity && hasValidPersonalCapitalFloor
    ? Math.max(0, currentEquity - personalCapitalFloor)
    : null

  const hasValidLiquidationBalance =
  liquidationBalance !== null &&
  Number.isFinite(liquidationBalance) &&
  liquidationBalance >= 0

const brokerLiquidationBuffer =
  hasValidCurrentEquity && hasValidLiquidationBalance
    ? currentEquity - liquidationBalance
    : null

  const remainingDrawdownBuffer =
  economicExposure === null || brokerLiquidationBuffer === null
    ? null
    : Math.max(0, Math.min(economicExposure, brokerLiquidationBuffer))

  const reasons: string[] = []

  if (!hasValidCurrentEquity) {
    reasons.push('Current equity is required and must be finite.')
  }

  if (
  personalCapitalFloor === null ||
  !Number.isFinite(personalCapitalFloor) ||
  personalCapitalFloor < 0
) {
  reasons.push('Personal capital floor must be a valid, non-negative amount.')
}

  if (!hasValidLiquidationBalance) {
  reasons.push(
    'Broker liquidation threshold must be a valid, non-negative amount.',
  )
}

  if (input.intendedPortfolio.length === 0) {
    reasons.push('An intended portfolio is required to assess operational viability.')
  }
  if (
    input.availableMargin === null ||
    !Number.isFinite(input.availableMargin) ||
    input.availableMargin < 0
  ) {
    reasons.push('A valid, non-negative available margin is required.')
  }

  let aggregateInitialMargin = 0
  let aggregateMaintenanceMargin = 0
  let marginDataComplete = true
  let portfolioValid = true
  let contractLimitsExceeded = false

  const instrumentsById = new Map(
    input.instruments.map((instrument) => [instrument.id, instrument]),
  )

  const settingsByInstrumentId = new Map(
    input.operatingSettings.map((setting) => [
      setting.instrumentId,
      setting,
    ]),
  )


const aggregatedPositions = new Map<string, number>()

for (const position of input.intendedPortfolio) {
  if (!Number.isSafeInteger(position.contracts) || position.contracts <= 0) {
    reasons.push(
      `Invalid contract quantity for instrument ${position.instrumentId}.`,
    )
    portfolioValid = false
    continue
  }

  const totalContracts =
    (aggregatedPositions.get(position.instrumentId) ?? 0) +
    position.contracts

  if (!Number.isSafeInteger(totalContracts)) {
    reasons.push(
      `Combined contract quantity exceeds the safe integer limit for instrument ${position.instrumentId}.`,
    )
    portfolioValid = false
    continue
  }

  aggregatedPositions.set(position.instrumentId, totalContracts)
}

for (const [instrumentId, contracts] of aggregatedPositions) {
  if (!instrumentsById.has(instrumentId)) {
    reasons.push(`Instrument ${instrumentId} was not found.`)
    portfolioValid = false
    continue
  }

  const settings = settingsByInstrumentId.get(instrumentId)

  if (
  !settings ||
  settings.initialMargin === null ||
  !Number.isFinite(settings.initialMargin) ||
  settings.initialMargin < 0 ||
  settings.maintenanceMargin === null ||
  !Number.isFinite(settings.maintenanceMargin) ||
  settings.maintenanceMargin < 0
) {
    reasons.push(
      `Complete margin settings are required for instrument ${instrumentId}.`,
    )
    marginDataComplete = false
    continue
  }

  if (
  settings.intendedMaxContracts !== null &&
  (!Number.isSafeInteger(settings.intendedMaxContracts) ||
    settings.intendedMaxContracts <= 0)
) {
  reasons.push(
    `Invalid configured contract limit for instrument ${instrumentId}.`,
  )
  portfolioValid = false
  continue
}

if (
  settings.intendedMaxContracts !== null &&
  contracts > settings.intendedMaxContracts
) {
    reasons.push(
      `Intended position exceeds the configured contract limit for instrument ${instrumentId}.`,
    )
    contractLimitsExceeded = true
  }

  const positionInitialMargin = settings.initialMargin * contracts
const positionMaintenanceMargin = settings.maintenanceMargin * contracts

if (
  !Number.isFinite(positionInitialMargin) ||
  !Number.isFinite(positionMaintenanceMargin) ||
  !Number.isFinite(aggregateInitialMargin + positionInitialMargin) ||
  !Number.isFinite(aggregateMaintenanceMargin + positionMaintenanceMargin)
) {
  reasons.push(
    `Margin calculation exceeds the supported numeric range for instrument ${instrumentId}.`,
  )
  marginDataComplete = false
  continue
}

aggregateInitialMargin += positionInitialMargin
aggregateMaintenanceMargin += positionMaintenanceMargin
}

  const marginTotalsKnown =
    marginDataComplete &&
    portfolioValid &&
    Number.isFinite(aggregateInitialMargin) &&
    Number.isFinite(aggregateMaintenanceMargin)

  if (!marginTotalsKnown) {
    aggregateInitialMargin = 0
    aggregateMaintenanceMargin = 0
  }

  const initialMarginResult = marginTotalsKnown
    ? aggregateInitialMargin
    : null

  const maintenanceMarginResult = marginTotalsKnown
    ? aggregateMaintenanceMargin
    : null

  let operationalStatus: OperationalStatus = 'undetermined'

   if (
    input.intendedPortfolio.length > 0 &&
    marginTotalsKnown &&
    input.availableMargin !== null &&
    Number.isFinite(input.availableMargin) &&
    input.availableMargin >= 0
  ) {

    if (contractLimitsExceeded) {
      operationalStatus = 'not_viable'
    } else if (input.availableMargin < aggregateInitialMargin) {
      operationalStatus = 'not_viable'
      reasons.push('Available margin is below aggregate initial margin.')
    } else {
      operationalStatus = 'viable'
    }
  }

  return {
    accountType: 'personal',
    economicExposure,
    remainingDrawdownBuffer,
    brokerLiquidationBuffer,
    aggregateInitialMargin: initialMarginResult,
    aggregateMaintenanceMargin: maintenanceMarginResult,
    payoutRemaining: null,
    operationalStatus,
    reasons,
  }
}
