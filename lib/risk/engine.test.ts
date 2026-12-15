import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { calculateRisk } from './engine.ts'

describe('TradePilot risk engine', () => {
  it('calculates NQ risk including commission and fees', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, true)
    assert.equal(result.riskPerContract, 205.75)
    assert.equal(result.contracts, 1)
    assert.equal(result.totalRisk, 205.75)
    assert.equal(result.rejectionReason, null)
  })
  it('calculates equal risk for equivalent long and short trades', () => {
    const baseInput = {
      accountId: 'test-account',
      accountType: 'personal' as const,
      entryPrice: 21000,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    }

    const longResult = calculateRisk({
      ...baseInput,
      direction: 'long',
      stopPrice: 20990,
    })

    const shortResult = calculateRisk({
      ...baseInput,
      direction: 'short',
      stopPrice: 21010,
    })

    assert.equal(longResult.isValid, true)
    assert.equal(shortResult.isValid, true)
    assert.equal(longResult.riskPerContract, shortResult.riskPerContract)
    assert.equal(longResult.contracts, shortResult.contracts)
    assert.equal(longResult.totalRisk, shortResult.totalRisk)
  })
      it('rejects a trade when the remaining daily loss budget is insufficient', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 500,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 400,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Available risk budget is insufficient for one contract.',
    )
  })
  it('rejects a trade when existing open risk leaves insufficient capacity', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 500,
        maxContracts: 5,
      },
      existingOpenRisk: 400,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Available risk budget is insufficient for one contract.',
    )
  })
  it('respects the maximum contract limit', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: 3000,
        maxTotalOpenRisk: 3000,
        maxContracts: 3,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, true)
    assert.equal(result.contracts, 3)
    assert.equal(result.totalRisk, 617.25)
  })
  it('rejects a long trade when the stop is above entry', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 21010,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'For a long trade, the stop must be below entry.',
    )
  })
  it('rejects prices that do not align with the instrument tick size', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990.1,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Entry and stop prices must align with the instrument tick size.',
    )
  })
  it('rejects inconsistent instrument tick specifications', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 6,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Instrument tick value is inconsistent.',
    )
  })
  it('rejects negative commission values', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: -4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Commission and fees cannot be negative.',
    )
  })
  it('rejects negative existing open risk', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: -100,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Existing risk and daily loss cannot be negative.',
    )
  })
  it('rejects negative daily loss used', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: -100,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Existing risk and daily loss cannot be negative.',
    )
  })
  it('rejects negative monetary risk limits', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: -250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'A monetary risk limit is invalid.',
    )
  })
  it('rejects a zero maximum contract limit', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 0,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Maximum contracts must be a positive integer.',
    )
  })
  it('rejects a fractional maximum contract limit', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 2.5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Maximum contracts must be a positive integer.',
    )
  })
  it('rejects calculations when no monetary risk limits are configured', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: null,
        dailyLossLimit: null,
        maxTotalOpenRisk: null,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'At least one monetary risk limit must be configured.',
    )
  })
  it('rejects non-finite numeric inputs', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: Infinity,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'All numeric inputs must be finite numbers.',
    )
  })
  it('rejects a zero entry price', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 0,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Prices and instrument specifications must be positive.',
    )
  })
  it('rejects a negative stop price', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: -1,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Prices and instrument specifications must be positive.',
    )
  })
  it('rejects a negative instrument point value', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: -20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Prices and instrument specifications must be positive.',
    )
  })
  it('rejects a zero instrument tick size', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Prices and instrument specifications must be positive.',
    )
  })
  it('rejects a negative instrument tick value', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: -5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Prices and instrument specifications must be positive.',
    )
  })
  it('rejects a short trade when the stop is below entry', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'short',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'For a short trade, the stop must be above entry.',
    )
  })
  it('rejects negative other fees', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: -1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Commission and fees cannot be negative.',
    )
  })
  it('rejects a blank account ID', () => {
    const result = calculateRisk({
      accountId: '   ',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 250,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 1500,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Account ID is required.',
    )
  })
it('calculates risk correctly for all four MVP instruments', () => {
  const instruments = [
    { id: 'nq', symbol: 'NQ', pointValue: 20, tickSize: 0.25, tickValue: 5 },
    { id: 'mnq', symbol: 'MNQ', pointValue: 2, tickSize: 0.25, tickValue: 0.5 },
    { id: 'es', symbol: 'ES', pointValue: 50, tickSize: 0.25, tickValue: 12.5 },
    { id: 'mes', symbol: 'MES', pointValue: 5, tickSize: 0.25, tickValue: 1.25 },
  ]

    const expectedRiskPerContract = {
    NQ: 205.75,
    MNQ: 25.75,
    ES: 505.75,
    MES: 55.75,
  }

  for (const instrument of instruments) {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument,
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: 3000,
        maxTotalOpenRisk: 3000,
        maxContracts: 10,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, true, `${instrument.symbol} should be valid`)
    assert.equal(
      result.riskPerContract,
      expectedRiskPerContract[instrument.symbol as keyof typeof expectedRiskPerContract],
      `${instrument.symbol} risk per contract`,
    )
  }
})

it('allows exactly two contracts at the exact risk budget boundary', () => {
  const result = calculateRisk({
    accountId: 'test-account',
    accountType: 'personal',
    direction: 'long',
    entryPrice: 21000,
    stopPrice: 20990,
    instrument: {
      id: 'nq',
      symbol: 'NQ',
      pointValue: 20,
      tickSize: 0.25,
      tickValue: 5,
    },
    commission: {
      commissionPerContractRoundTrip: 4.5,
      otherFeesPerContractRoundTrip: 1.25,
    },
    riskSettings: {
      maxRiskPerTrade: 411.5,
      dailyLossLimit: 1000,
      maxTotalOpenRisk: 1500,
      maxContracts: 5,
    },
    existingOpenRisk: 0,
    dailyLossUsed: 0,
  })

  assert.equal(result.isValid, true)
  assert.equal(result.contracts, 2)
  assert.equal(result.totalRisk, 411.5)
})
it('limits sizing to one contract when budget is one cent below the two-contract boundary', () => {
  const result = calculateRisk({
    accountId: 'test-account',
    accountType: 'personal',
    direction: 'long',
    entryPrice: 21000,
    stopPrice: 20990,
    instrument: {
      id: 'nq',
      symbol: 'NQ',
      pointValue: 20,
      tickSize: 0.25,
      tickValue: 5,
    },
    commission: {
      commissionPerContractRoundTrip: 4.5,
      otherFeesPerContractRoundTrip: 1.25,
    },
    riskSettings: {
      maxRiskPerTrade: 411.49,
      dailyLossLimit: 1000,
      maxTotalOpenRisk: 1500,
      maxContracts: 5,
    },
    existingOpenRisk: 0,
    dailyLossUsed: 0,
  })

  assert.equal(result.isValid, true)
  assert.equal(result.contracts, 1)
  assert.equal(result.totalRisk, 205.75)
})
it('calculates position size when maximum contracts is unlimited', () => {
  const result = calculateRisk({
    accountId: 'test-account',
    accountType: 'personal',
    direction: 'long',
    entryPrice: 21000,
    stopPrice: 20990,
    instrument: {
      id: 'nq',
      symbol: 'NQ',
      pointValue: 20,
      tickSize: 0.25,
      tickValue: 5,
    },
    commission: {
      commissionPerContractRoundTrip: 4.5,
      otherFeesPerContractRoundTrip: 1.25,
    },
    riskSettings: {
      maxRiskPerTrade: 1500,
      dailyLossLimit: 3000,
      maxTotalOpenRisk: 3000,
      maxContracts: null,
    },
    existingOpenRisk: 0,
    dailyLossUsed: 0,
  })

  assert.equal(result.isValid, true)
  assert.equal(result.contracts, 7)
  assert.equal(result.totalRisk, 1440.25)
  })
  it('rejects a trade when the daily loss limit is fully used', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: 1000,
        maxTotalOpenRisk: 3000,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 1000,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Available risk budget is insufficient for one contract.',
    )
  })
  it('rejects a trade when the total open-risk limit is fully used', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: 3000,
        maxTotalOpenRisk: 1000,
        maxContracts: 5,
      },
      existingOpenRisk: 1000,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Available risk budget is insufficient for one contract.',
    )
  })
  it('rejects a negative maximum total open-risk limit', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: 3000,
        maxTotalOpenRisk: -100,
        maxContracts: null,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(result.rejectionReason, 'A monetary risk limit is invalid.')
  })
  it('rejects a calculation when commission and fees overflow', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 1e308,
        otherFeesPerContractRoundTrip: 1e308,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: 3000,
        maxTotalOpenRisk: 3000,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Risk per contract must be greater than zero.',
    )
  })
 it('rejects a calculation when the contract quantity exceeds the safe integer limit', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'nq',
        symbol: 'NQ',
        pointValue: 20,
        tickSize: 0.25,
        tickValue: 5,
      },
      commission: {
        commissionPerContractRoundTrip: 4.5,
        otherFeesPerContractRoundTrip: 1.25,
      },
      riskSettings: {
        maxRiskPerTrade: Number.MAX_VALUE,
        dailyLossLimit: null,
        maxTotalOpenRisk: null,
        maxContracts: null,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

        assert.equal(result.isValid, false)
    assert.equal(result.contracts, 0)
    assert.equal(
      result.rejectionReason,
      'Calculated contract quantity exceeds the safe integer limit.',
    )
  })
  it('rejects prices when tick calculations overflow', () => {
    const result = calculateRisk({
      accountId: 'test-account',
      accountType: 'personal',
      direction: 'long',
      entryPrice: 21000,
      stopPrice: 20990,
      instrument: {
        id: 'test',
        symbol: 'TEST',
        pointValue: 1,
        tickSize: Number.MIN_VALUE,
        tickValue: 1,
      },
      commission: {
        commissionPerContractRoundTrip: 0,
        otherFeesPerContractRoundTrip: 0,
      },
      riskSettings: {
        maxRiskPerTrade: 1500,
        dailyLossLimit: null,
        maxTotalOpenRisk: null,
        maxContracts: 5,
      },
      existingOpenRisk: 0,
      dailyLossUsed: 0,
    })

    assert.equal(result.isValid, false)
  })
})