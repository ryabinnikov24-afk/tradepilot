
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { calculateEconomicExposure } from './economic-exposure.ts'

const baseInput = {
  accountId: 'test-account',
  accountType: 'personal' as const,
  economicExposure: {
    payoutProfitTarget: null,
    payoutEligibilityBalance: null,
    liquidationBalance: 48000,
    personalCapitalFloor: 45000,
    evaluationFeesPaid: 0,
    evaluationFeesRecovered: 0,
    drawdownType: null,
    initialDrawdownAllowance: null,
    trailingDrawdownAmount: null,
    highWaterMark: null,
    drawdownLockTrigger: null,
    lockedLiquidationBalance: null,
    drawdownThresholdLocked: false,
  },
  equity: {
    currentBalance: 50000,
    currentEquity: 50000,
  },
  riskSettings: {
    maxRiskPerTrade: 250,
    dailyLossLimit: 1000,
    maxTotalOpenRisk: 1500,
    maxContracts: 5,
  },
  availableMargin: 10000,
  instruments: [
    {
      id: 'nq',
      symbol: 'NQ',
      pointValue: 20,
      tickSize: 0.25,
      tickValue: 5,
    },
    {
      id: 'es',
      symbol: 'ES',
      pointValue: 50,
      tickSize: 0.25,
      tickValue: 12.5,
    },
  ],
  operatingSettings: [
    {
      accountId: 'test-account',
      instrumentId: 'nq',
      initialMargin: 20000,
      maintenanceMargin: 18000,
      intendedMaxContracts: 5,
    },
    {
      accountId: 'test-account',
      instrumentId: 'es',
      initialMargin: 12000,
      maintenanceMargin: 10000,
      intendedMaxContracts: 3,
    },
  ],
  intendedPortfolio: [
    { instrumentId: 'nq', contracts: 1 },
  ],
}

describe('TradePilot economic exposure', () => {
  it('calculates personal economic exposure above the capital floor', () => {
    const result = calculateEconomicExposure(baseInput)

    assert.equal(result.economicExposure, 5000)
  })

  it('keeps broker liquidation buffer separate from economic exposure', () => {
    const result = calculateEconomicExposure(baseInput)

    assert.equal(result.brokerLiquidationBuffer, 2000)
    assert.equal(result.economicExposure, 5000)
  })

  it('uses the lower of capital floor and broker liquidation buffers', () => {
    const result = calculateEconomicExposure(baseInput)

    assert.equal(result.remainingDrawdownBuffer, 2000)
  })

  it('aggregates margin across multiple instruments', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      intendedPortfolio: [
        { instrumentId: 'nq', contracts: 1 },
        { instrumentId: 'es', contracts: 2 },
      ],
    })

    assert.equal(result.aggregateInitialMargin, 44000)
    assert.equal(result.aggregateMaintenanceMargin, 38000)
    assert.equal(result.operationalStatus, 'not_viable')
  })

  it('rejects a portfolio exceeding an instrument contract limit', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      intendedPortfolio: [
        { instrumentId: 'nq', contracts: 6 },
      ],
    })

    assert.equal(result.operationalStatus, 'not_viable')
  })

  it('aggregates duplicate positions before checking contract limits', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      intendedPortfolio: [
        { instrumentId: 'nq', contracts: 3 },
        { instrumentId: 'nq', contracts: 3 },
      ],
    })

    assert.equal(result.operationalStatus, 'not_viable')
  })

  it('returns undetermined when required margin settings are missing', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      operatingSettings: [],
    })

    assert.equal(result.operationalStatus, 'undetermined')
    assert.equal(result.aggregateInitialMargin, null)
  })

  it('returns undetermined when available margin is missing', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      availableMargin: null,
    })

    assert.equal(result.operationalStatus, 'undetermined')
  })

  it('returns undetermined when available margin is invalid', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      availableMargin: Number.NaN,
    })

    assert.equal(result.operationalStatus, 'undetermined')
  })

  it('returns undetermined when an instrument is unknown', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      intendedPortfolio: [
        { instrumentId: 'unknown', contracts: 1 },
      ],
    })

    assert.equal(result.operationalStatus, 'undetermined')
  })

  it('returns undetermined for invalid contract quantities', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      intendedPortfolio: [
        { instrumentId: 'nq', contracts: 0 },
      ],
    })

    assert.equal(result.operationalStatus, 'undetermined')
  })
  it('returns null exposure values when current equity is invalid', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      equity: {
        currentBalance: 50000,
        currentEquity: Number.NaN,
      },
    })

    assert.equal(result.economicExposure, null)
    assert.equal(result.brokerLiquidationBuffer, null)
    assert.equal(result.remainingDrawdownBuffer, null)
  })
  it('returns null economic exposure when personal capital floor is invalid', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    economicExposure: {
      ...baseInput.economicExposure,
      personalCapitalFloor: Number.NaN,
    },
  })

  assert.equal(result.economicExposure, null)
  assert.equal(result.remainingDrawdownBuffer, null)
})
it('returns null broker liquidation buffer when liquidation balance is invalid', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    economicExposure: {
      ...baseInput.economicExposure,
      liquidationBalance: Number.NaN,
    },
  })

  assert.equal(result.brokerLiquidationBuffer, null)
  assert.equal(result.remainingDrawdownBuffer, null)
})
  it('does not use nominal account balance as the capital floor', () => {
    const result = calculateEconomicExposure({
      ...baseInput,
      equity: {
        currentBalance: 100000,
        currentEquity: 50000,
      },
    })

    assert.equal(result.economicExposure, 5000)
  })
  it('rejects invalid initial margin values', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    operatingSettings: [
      {
        ...baseInput.operatingSettings[0],
        initialMargin: Number.NaN,
      },
      baseInput.operatingSettings[1],
    ],
  })

  assert.equal(result.aggregateInitialMargin, null)
  assert.equal(result.operationalStatus, 'undetermined')
})
it('rejects invalid configured contract limits', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    operatingSettings: [
      {
        ...baseInput.operatingSettings[0],
        intendedMaxContracts: 0,
      },
      baseInput.operatingSettings[1],
    ],
  })

  assert.equal(result.operationalStatus, 'undetermined')
  assert.equal(result.aggregateInitialMargin, null)
})
it('rejects margin calculations that exceed the numeric range', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    operatingSettings: [
      {
        ...baseInput.operatingSettings[0],
        initialMargin: Number.MAX_VALUE,
        maintenanceMargin: Number.MAX_VALUE,
      },
      baseInput.operatingSettings[1],
    ],
    intendedPortfolio: [{ instrumentId: 'nq', contracts: 2 }],
  })

  assert.equal(result.aggregateInitialMargin, null)
  assert.equal(result.aggregateMaintenanceMargin, null)
  assert.equal(result.operationalStatus, 'undetermined')
})
it('considers a portfolio viable when available margin equals initial margin', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    availableMargin: 20000,
    intendedPortfolio: [{ instrumentId: 'nq', contracts: 1 }],
  })

  assert.equal(result.aggregateInitialMargin, 20000)
  assert.equal(result.operationalStatus, 'viable')
})
it('rejects a portfolio when available margin is below initial margin', () => {
  const result = calculateEconomicExposure({
    ...baseInput,
    availableMargin: 19999,
    intendedPortfolio: [{ instrumentId: 'nq', contracts: 1 }],
  })

  assert.equal(result.aggregateInitialMargin, 20000)
  assert.equal(result.operationalStatus, 'not_viable')
})
})
describe('TradePilot economic exposure — funded accounts', () => {
  const fundedBaseInput = {
    ...baseInput,
    accountType: 'funded' as const,
    economicExposure: {
      ...baseInput.economicExposure,
      personalCapitalFloor: null,
      liquidationBalance: 48000,
      payoutEligibilityBalance: 52000,
      highWaterMark: 60000,
      trailingDrawdownAmount: 1500,
      drawdownType: 'intraday' as const,
      drawdownLockTrigger: 55000,
      lockedLiquidationBalance: 50000,
      drawdownThresholdLocked: true,
    },
  }

  it('calculates exposure and buffer from equity and liquidation balance', () => {
    const result = calculateEconomicExposure(fundedBaseInput)

    assert.equal(result.accountType, 'funded')
    assert.equal(result.economicExposure, 2000)
    assert.equal(result.remainingDrawdownBuffer, 2000)
  })

  it('returns zero exposure and buffer when equity is below liquidation balance', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      equity: { currentBalance: 46000, currentEquity: 46000 },
    })

    assert.equal(result.economicExposure, 0)
    assert.equal(result.remainingDrawdownBuffer, 0)
  })

  it('returns zero exposure and buffer when equity equals liquidation balance', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      equity: { currentBalance: 48000, currentEquity: 48000 },
    })

    assert.equal(result.economicExposure, 0)
    assert.equal(result.remainingDrawdownBuffer, 0)
  })

  it('calculates payout remaining from the payout eligibility balance', () => {
    const result = calculateEconomicExposure(fundedBaseInput)

    assert.equal(result.payoutRemaining, 2000)
  })

  it('returns zero payout remaining when equity is at or above eligibility', () => {
    const atEligibility = calculateEconomicExposure({
      ...fundedBaseInput,
      equity: { currentBalance: 52000, currentEquity: 52000 },
    })
    const aboveEligibility = calculateEconomicExposure({
      ...fundedBaseInput,
      equity: { currentBalance: 55000, currentEquity: 55000 },
    })

    assert.equal(atEligibility.payoutRemaining, 0)
    assert.equal(aboveEligibility.payoutRemaining, 0)
  })

  it('returns null payout remaining when the payout threshold is null', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        payoutEligibilityBalance: null,
      },
    })

    assert.equal(result.payoutRemaining, null)
  })

  it('returns null payout remaining when the payout threshold is invalid', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        payoutEligibilityBalance: Number.NaN,
      },
    })

    assert.equal(result.payoutRemaining, null)
  })

  it('returns null exposure and buffer when liquidation balance is null', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        liquidationBalance: null,
      },
    })

    assert.equal(result.economicExposure, null)
    assert.equal(result.remainingDrawdownBuffer, null)
    assert.ok(
      result.reasons.includes(
        'Broker liquidation threshold must be a valid, non-negative amount.',
      ),
    )
  })

  it('returns null exposure and buffer when liquidation balance is invalid', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        liquidationBalance: Number.NaN,
      },
    })

    assert.equal(result.economicExposure, null)
    assert.equal(result.remainingDrawdownBuffer, null)
    assert.ok(
      result.reasons.includes(
        'Broker liquidation threshold must be a valid, non-negative amount.',
      ),
    )
  })

  it('returns null exposure and buffer when liquidation balance is negative', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        liquidationBalance: -100,
      },
    })

    assert.equal(result.economicExposure, null)
    assert.equal(result.remainingDrawdownBuffer, null)
    assert.ok(
      result.reasons.includes(
        'Broker liquidation threshold must be a valid, non-negative amount.',
      ),
    )
  })

  it('returns null exposure and buffer when current equity is invalid', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      equity: { currentBalance: 50000, currentEquity: Number.NaN },
    })

    assert.equal(result.economicExposure, null)
    assert.equal(result.remainingDrawdownBuffer, null)
    assert.ok(
      result.reasons.includes('Current equity is required and must be finite.'),
    )
  })

  it('ignores the nominal advertised balance', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      equity: { currentBalance: 100000, currentEquity: 50000 },
    })

    assert.equal(result.economicExposure, 2000)
    assert.equal(result.remainingDrawdownBuffer, 2000)
  })

  it('ignores drawdown-derived fields', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        highWaterMark: 99999,
        trailingDrawdownAmount: 30000,
        drawdownType: 'static' as const,
        drawdownLockTrigger: 1,
        lockedLiquidationBalance: 50000,
        drawdownThresholdLocked: true,
      },
    })

    assert.equal(result.economicExposure, 2000)
    assert.equal(result.remainingDrawdownBuffer, 2000)
  })

  it('returns null margin aggregates even when operating settings exist', () => {
    const result = calculateEconomicExposure(fundedBaseInput)

    assert.ok(fundedBaseInput.operatingSettings.length > 0)
    assert.equal(result.aggregateInitialMargin, null)
    assert.equal(result.aggregateMaintenanceMargin, null)
  })

  it('produces no margin-related validation reasons for funded accounts', () => {
    const result = calculateEconomicExposure({
      ...fundedBaseInput,
      availableMargin: null,
      intendedPortfolio: [],
    })

    assert.equal(
      result.reasons.some((reason) => /margin|portfolio/i.test(reason)),
      false,
    )
  })

  it('reports undetermined operational status with the exact approved reason', () => {
    const result = calculateEconomicExposure(fundedBaseInput)

    assert.equal(result.operationalStatus, 'undetermined')
    assert.ok(
      result.reasons.includes(
        'Funded-account operational viability assessment is not implemented.',
      ),
    )
  })

  it('leaves evaluation accounts undetermined and personal accounts on the capital floor', () => {
    const evaluation = calculateEconomicExposure({
      ...fundedBaseInput,
      accountType: 'evaluation' as const,
    })

    assert.equal(evaluation.accountType, 'evaluation')
    assert.equal(evaluation.economicExposure, null)
    assert.equal(evaluation.operationalStatus, 'undetermined')

    const personal = calculateEconomicExposure({
      ...fundedBaseInput,
      accountType: 'personal' as const,
      economicExposure: {
        ...fundedBaseInput.economicExposure,
        personalCapitalFloor: 45000,
      },
    })

    assert.equal(personal.accountType, 'personal')
    assert.equal(personal.economicExposure, 5000)
  })
})
