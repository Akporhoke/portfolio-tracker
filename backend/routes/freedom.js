// Mount ONLY behind the same login/ownership guard as your portfolio routes.
const express = require('express');
const router = express.Router();
const Portfolio = require('../models/portfolio');
const FreedomProfile = require('../models/FreedomProfile');
const quoteStore = require('../services/quoteStore');
const calendarService = require('../services/marketCalendarService');
const { getFxRates } = require('../utils/exchangeRate');
const { valueHoldings, calculateFreedom } = require('../utils/freedomCalc');

const Dividend = require('../models/Dividend');
const HoldingDate = require('../models/HoldingDate');
const { upcomingDividends, paidDividends } = require('../utils/dividendCalc');
const { confirmDividend } = require('../services/dividendConfirm');

const FIELDS = ['monthlySpend', 'debt', 'outsideSavings', 'monthlyInvest', 'targetYear', 'rate'];

async function getHoldings(userId) {
    const portfolio = await Portfolio.findOne({ userId }).lean();
    const stocks = (portfolio && portfolio.stocks) || [];
    const quotes = await quoteStore.getStoredQuotes(
        stocks.map(s => ({ ticker: s.ticker, market: s.market })));

    const states = {};
    for (const market of new Set(stocks.map(s => s.market))) {
        states[market] = await calendarService.getMarketState(market);
    }

    return stocks.map(s => {
        const quote = quotes.get(`${s.ticker}|${s.market}`);
        const fresh = quote && Number(quote.price) > 0;
        const status = fresh
            ? calendarService.assessQuote(s.market, quote, states[s.market]).status
            : 'stale';
        return {
            ticker: s.ticker,
            market: s.market,
            quantity: s.quantity,
            buyPrice: s.buyPrice,
            price: fresh ? Number(quote.price) : s.currentPrice,
            stale: status === 'stale'
        };
    });
}

async function getUsdNgn() {
    try {
        return (await getFxRates()).usdToNgn;
    } catch (error) {
        console.error('[freedom] FX rate unavailable:', error.message);
        return null; // US holdings are then listed as not counted
    }
}

async function buildResponse(profile) {
    const value = valueHoldings(
        await getHoldings(profile.userId), await getUsdNgn());
    return {
        profile,
        result: calculateFreedom({ ...profile, holdingsValue: value.total }),
        stocksValue: Math.round(value.total),
        stocksGain: Math.round(value.gain),
        missingPrices: value.missing,
        stalePrices: value.stale
    };
}

router.get('/:userId', async (req, res) => {
    try {
        const profile = await FreedomProfile.findOne({ userId: req.params.userId }).lean();
        if (!profile) return res.json({ profile: null, result: null });
        res.json(await buildResponse(profile));
    } catch (error) {
        console.error('[GET freedom]', error);
        res.status(500).json({ error: 'Failed to load Freedom Number' });
    }
});

const dayOf = date => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' })
    .format(new Date(date));

// Portfolio stocks, with the buy date the user gave (if any) in place of the date added
async function getDatedStocks(userId) {
    const portfolio = await Portfolio.findOne({ userId }).lean();
    const dates = await HoldingDate.find({ userId }).lean();
    const byKey = new Map(dates.map(d => [`${d.market}|${d.ticker}`, d.boughtOn]));

    return ((portfolio && portfolio.stocks) || []).map(s => {
        const boughtOn = byKey.get(`${s.market}|${s.ticker}`) || null;
        return {
            ...s,
            boughtOn,
            // midday, so the day stays the same in Lagos
            dateAdded: boughtOn ? `${boughtOn}T12:00:00Z` : s.dateAdded
        };
    });
}

router.get('/:userId/holdings', async (req, res) => {
    try {
        const stocks = await getDatedStocks(req.params.userId);
        const records = await Dividend.find({ symbol: { $in: stocks.map(s => s.ticker) } }).lean();
        const today = dayOf(new Date());
        const items = [];

        for (const stock of stocks) {
            const own = [];
            for (const d of records) {
                if (d.symbol !== stock.ticker || (d.market || 'NGX') !== stock.market) continue;
                if (await confirmDividend(d) !== 'mismatch') own.push(d);
            }
            const start = dayOf(stock.dateAdded);
            const firstRecord = own.map(d => d.exDividendDate).filter(Boolean).sort()[0] || null;
            const next = upcomingDividends([stock], own, today, dayOf)[0];

            items.push({
                ticker: stock.ticker,
                market: stock.market,
                start,
                userGaveDate: Boolean(stock.boughtOn),
                paid: paidDividends(Number(stock.quantity) || 0, stock.market, own, start, today),
                recordsFrom: firstRecord && start < firstRecord ? firstRecord : null,
                next: next ? { amount: next.amount, currency: next.currency, paymentDate: next.paymentDate } : null
            });
        }
        res.json({ today, items });
    } catch (error) {
        console.error('[GET freedom holdings]', error);
        res.status(500).json({ error: 'Failed to load holdings' });
    }
});

router.put('/:userId/bought', async (req, res) => {
    try {
        const { userId } = req.params;
        const ticker = String(req.body.ticker || '').trim().toUpperCase();
        const market = String(req.body.market || '');
        const boughtOn = String(req.body.boughtOn || '');

        if (!ticker || !['NGX', 'US'].includes(market) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(boughtOn) || Number.isNaN(Date.parse(boughtOn)) ||
            boughtOn < '1990-01-01' || boughtOn > dayOf(new Date())) {
            return res.status(400).json({ error: 'Enter a valid date, not in the future' });
        }
        await HoldingDate.updateOne({ userId, market, ticker }, { $set: { boughtOn } }, { upsert: true });
        res.json({ success: true });
    } catch (error) {
        console.error('[PUT bought]', error);
        res.status(500).json({ error: 'Failed to save date' });
    }
});

router.get('/:userId/upcoming', async (req, res) => {
    try {
        const stocks = await getDatedStocks(req.params.userId);
        const today = dayOf(new Date());

        const records = await Dividend.find({
            symbol: { $in: stocks.map(s => s.ticker) },
            $or: [{ paymentDate: { $gte: today } }, { paymentDate: null, exDividendDate: { $gte: today } }]
        }).lean();

        const items = [];
        for (const { record, ...item } of upcomingDividends(stocks, records, today, dayOf)) {
            if (await confirmDividend(record) === 'mismatch') {
                console.warn('[freedom] dividend mismatch hidden:', record.symbol, record.exDividendDate);
                continue;
            }
            items.push(item);
        }
        res.json({ today, items });
    } catch (error) {
        console.error('[GET freedom upcoming]', error);
        res.status(500).json({ error: 'Failed to load dividends' });
    }
});

router.put('/:userId', async (req, res) => {
    try {
        const update = { lastConfirmedAt: new Date() };
        for (const key of FIELDS) {
            if (req.body[key] !== undefined) update[key] = req.body[key];
        }

        const { userId } = req.params;
        const doc = (await FreedomProfile.findOne({ userId }))
            || new FreedomProfile({ userId });
        doc.set(update);
        await doc.save();

        res.json(await buildResponse(doc.toObject()));
    } catch (error) {
        if (error.name === 'ValidationError') {
            return res.status(400).json({ error: 'Check the values you entered' });
        }
        console.error('[PUT freedom]', error);
        res.status(500).json({ error: 'Failed to save' });
    }
});

module.exports = router;
