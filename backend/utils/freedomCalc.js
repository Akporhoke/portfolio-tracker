const MILESTONES = [0.25, 0.5, 1, 5, 10, 25, 50, 100];
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

// holdings: [{ ticker, market, quantity, price, buyPrice, stale }]
function valueHoldings(holdings, usdNgn) {
    let total = 0;
    let gain = 0; // price change since buying, at today's exchange rate
    const missing = [];
    const stale = [];

    for (const h of holdings) {
        const price = num(h.price);
        const fx = h.market === 'US' ? num(usdNgn) : 1;

        if (!price || !fx) {
            missing.push(h.ticker);
            continue;
        }
        if (h.stale) stale.push(h.ticker);
        total += num(h.quantity) * price * fx;
        if (num(h.buyPrice)) gain += num(h.quantity) * (price - num(h.buyPrice)) * fx;
    }
    return { total, gain, missing, stale };
}

function calculateFreedom({ monthlySpend, outsideSavings, holdingsValue, rate = 0.03 }) {
    const spend = num(monthlySpend);
    const r = num(rate);
    if (!spend || !r) return null;

    const target = (spend * 12) / r;
    const saved = num(outsideSavings) + num(holdingsValue);
    const percent = (saved / target) * 100;
    const next = MILESTONES.find(m => m > percent) || null;

    return {
        target: Math.round(target),
        saved: Math.round(saved),
        percent: Math.round(percent * 100) / 100,
        coversMonthly: Math.round((saved * r) / 12),
        nextMilestone: next,
        amountToNext: next ? Math.ceil((target * next) / 100 - saved) : 0
    };
}

module.exports = { valueHoldings, calculateFreedom };
