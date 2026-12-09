const axios = require('axios');
const crypto = require('crypto');
const Dividend = require('../models/Dividend');

const BASE_URL = 'https://koboterminal.com/api/ngxdata/dividends';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SYMBOL_RE = /^[A-Z0-9]{2,20}$/;

const cleanDate = (v) => (typeof v === 'string' && DATE_RE.test(v) ? v : null);

function parseType(text = '') {
  if (/interim/i.test(text)) return 'interim';
  if (/final|full[- ]?year/i.test(text)) return 'final';
  return 'unknown';
}

function parsePeriod(text = '') {
  const m = text.match(/\b(H[12]|Q[1-4]|FY)\s*-?\s*(\d{4})\b/i);
  return m ? `${m[1].toUpperCase()} ${m[2]}` : null;
}

// Kobo no longer sends row_hash on its records. When it is missing we build a
// stable one from the record's own fields. The "gen:" prefix marks it.
function makeRowHash(market, symbol, exDate, recordDate, payDate, dps) {
  const parts = [market, symbol, exDate, recordDate, payDate, dps]
    .map((v) => (v === null || v === undefined ? '' : String(v)));
  return 'gen:' + crypto.createHash('sha1').update(parts.join('|')).digest('hex');
}

async function fetchHistory(symbol) {
  const key = process.env.KOBO_TERMINAL_API_KEY;
  if (!key) throw new Error('KOBO_TERMINAL_API_KEY is not configured');
  if (!SYMBOL_RE.test(symbol)) throw new Error(`Invalid symbol: ${symbol}`);

  const res = await axios.get(`${BASE_URL}/${encodeURIComponent(symbol)}`, {
    headers: { 'X-API-Key': key },
    timeout: 15000
  });

  if (!res.data || res.data.success !== true || !Array.isArray(res.data.history)) {
    throw new Error(`Unexpected response shape for ${symbol}`);
  }
  return res.data;
}


function normalize(rec, fallbackName) {
  if (!rec || !rec.symbol) return null;

  const symbol = String(rec.symbol).toUpperCase();
  const market = rec.exchange || 'NGX';
  const dps = Number(rec.dividend_per_share);
  const dividendPerShare = Number.isFinite(dps) ? dps : null;
  const text = rec.raw_declared_text || '';

  const exDividendDate = cleanDate(rec.ex_dividend_date);
  const recordDate = cleanDate(rec.record_date);
  const paymentDate = cleanDate(rec.pay_date);

  const hasProviderHash = Boolean(rec.row_hash);
  const rowHash = hasProviderHash
    ? rec.row_hash
    : makeRowHash(market, symbol, exDividendDate, recordDate, paymentDate, dividendPerShare);

  return {
    rowHash,
    hasProviderHash,
    market,
    symbol,
    companyName: (() => {
      const own = (rec.company_name || '').trim();
      const usable = own && own.toUpperCase() !== symbol;
      return (usable ? own : (fallbackName || '').trim()) || own || null;
    })(),
    dividendPerShare,
    currency: rec.currency || 'NGN',
    dividendType: parseType(text),
    financialPeriod: parsePeriod(text),
    exDividendDate,
    recordDate,
    paymentDate,
    rawDeclaredText: text || null,
    rawAmountText: rec.raw_amount_text ?? null,
    source: 'Kobo Terminal',
    providerSourceName: rec.source_name || null,
    providerUpdatedAt: rec.updated_at ? new Date(rec.updated_at) : null
  };
}

// Builds one bulkWrite operation for a normalized record.
// - Provider hash: match on rowHash, as before.
// - Generated hash: match on the dividend's own dates, so records already stored
//   under Kobo's old row_hash are updated in place instead of duplicated.
function buildOperation(r, now) {
  const { hasProviderHash, rowHash, ...fields } = r;

  if (hasProviderHash) {
    return {
      updateOne: {
        filter: { rowHash },
        update: { $set: { rowHash, ...fields, lastCheckedAt: now } },
        upsert: true
      }
    };
  }

  return {
    updateOne: {
      filter: {
        market: fields.market,
        symbol: fields.symbol,
        exDividendDate: fields.exDividendDate,
        recordDate: fields.recordDate,
        paymentDate: fields.paymentDate
      },
      update: {
        $set: { ...fields, lastCheckedAt: now },
        $setOnInsert: { rowHash }
      },
      upsert: true
    }
  };
}

async function syncSymbol(symbol) {
  const data = await fetchHistory(symbol.toUpperCase());
  const now = new Date();
  const goodName = [data.company_name, ...data.history.map((r) => r.company_name)]
    .map((n) => (n || '').trim())
    .find((n) => n && n.toUpperCase() !== symbol.toUpperCase()) || null;

  const records = data.history.map((r) => normalize(r, goodName)).filter(Boolean);
  const skipped = data.history.length - records.length;

  if (data.history.length > 0 && records.length === 0) {
    // Kobo returned records but none were usable: never report that as success
    throw new Error(`All ${data.history.length} records for ${symbol} were unusable`);
  }

  if (records.length === 0) return { symbol, fetched: data.history.length, upserted: 0, modified: 0, skipped };

  const result = await Dividend.bulkWrite(records.map((r) => buildOperation(r, now)));

  // Kobo sometimes revises a dividend's ex-date or record date. The revised record
  // is saved as a new row, which would leave the old one on the calendar too.
  // Remove rows of the same dividend (same payment date) that this fetch did not
  // touch, so the calendar never shows one dividend twice.
  const payDates = [...new Set(records.map((r) => r.paymentDate).filter(Boolean))];
  let removed = 0;

  if (payDates.length) {
    const del = await Dividend.deleteMany({
      market: records[0].market,
      symbol: records[0].symbol,
      paymentDate: { $in: payDates },
      lastCheckedAt: { $not: { $gte: now } }
    });
    removed = del.deletedCount || 0;
  }

  return {
    symbol,
    fetched: data.history.length,
    upserted: result.upsertedCount,
    modified: result.modifiedCount,
    removed,
    skipped
  };
}

module.exports = { fetchHistory, normalize, syncSymbol };