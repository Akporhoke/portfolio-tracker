const TAX = { NGX: 0.10, US: 0.30 }; // estimated withholding tax

// stocks: portfolio stocks. records: Dividend documents. today: 'YYYY-MM-DD'
// dayOf: turns a date into 'YYYY-MM-DD'
function upcomingDividends(stocks, records, today, dayOf) {
    const groups = new Map();
    for (const d of records) {
        if (!(d.dividendPerShare > 0) || !d.exDividendDate) continue;
        if (d.paymentDate && d.paymentDate < today) continue;
        const key = [d.market || 'NGX', d.symbol, d.exDividendDate, d.paymentDate, d.dividendType].join('|');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(d);
    }

    const out = [];
    for (const same of groups.values()) {
        // Same payment recorded with different amounts: show nothing
        if (new Set(same.map(d => d.dividendPerShare)).size > 1) continue;
        const d = same[0];
        const market = d.market || 'NGX';
        const exPassed = d.exDividendDate <= today;

        const quantity = stocks
            .filter(s => s.ticker === d.symbol && s.market === market)
            // after the ex-date, only shares recorded before it can count
            .filter(s => !exPassed || (s.dateAdded && dayOf(s.dateAdded) < d.exDividendDate))
            .reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
        if (!quantity) continue;

        out.push({
            record: d,
            symbol: d.symbol,
            currency: d.currency || (market === 'US' ? 'USD' : 'NGN'),
            amount: Math.round(quantity * d.dividendPerShare * (1 - TAX[market]) * 100) / 100,
            paymentDate: d.paymentDate || null,
            holdUntil: exPassed ? null : d.exDividendDate
        });
    }
    return out.sort((a, b) =>
        (a.paymentDate || '9999').localeCompare(b.paymentDate || '9999'));
}

// Dividends already paid on one holding since 'start' ('YYYY-MM-DD')
function paidDividends(quantity, market, records, start, today) {
    const groups = new Map();
    for (const d of records) {
        if (!(d.dividendPerShare > 0) || !d.exDividendDate || !d.paymentDate) continue;
        // must own it before the ex-date, and the payment date must have arrived
        if (d.exDividendDate <= start || d.paymentDate > today) continue;
        const key = [d.exDividendDate, d.paymentDate, d.dividendType].join('|');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(d);
    }
    const totals = {};
    for (const same of groups.values()) {
        if (new Set(same.map(d => d.dividendPerShare)).size > 1) continue;
        const currency = same[0].currency || (market === 'US' ? 'USD' : 'NGN');
        totals[currency] = (totals[currency] || 0) +
            quantity * same[0].dividendPerShare * (1 - TAX[market]);
    }
    return Object.entries(totals).map(([currency, amount]) =>
        ({ currency, amount: Math.round(amount * 100) / 100 }));
}

module.exports = { upcomingDividends, paidDividends };
