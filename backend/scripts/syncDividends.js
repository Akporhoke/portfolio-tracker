/**
 * backend/scripts/syncDividends.js
 *
 * Pulls dividend history from Kobo Terminal for many NGX symbols and upserts
 * every record into MongoDB so the Dividend Calendar is complete.
 *
 * Usage:
 *   node scripts/syncDividends.js                      -> symbols from scripts/symbols.txt
 *   node scripts/syncDividends.js ZENITHBANK GTCO      -> only these symbols
 *   node scripts/syncDividends.js --dry-run            -> fetch and print, write nothing
 *
 * Needs in backend/.env: MONGODB_URI and KOBO_TERMINAL_API_KEY
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const mongoose = require('mongoose');

const MARKET = 'NGX';
const DELAY_MS = 1200;      // pause between symbols to avoid rate limits
const MAX_RETRIES = 3;      // retries per symbol on 429 / 5xx / timeout

// ---------- Model ----------
// If you already have a dividend model for the calendar, delete this block,
// require your model instead, and adjust the field names in normalize() below.
const dividendSchema = new mongoose.Schema(
  {
    symbol: { type: String, required: true, index: true },
    market: { type: String, default: MARKET },
    amount: { type: Number, default: null },
    currency: { type: String, default: 'NGN' },
    type: { type: String, default: null },
    year: { type: Number, default: null },
    eventDate: { type: Date, required: true },    // the date the calendar shows the event on
    exDate: { type: Date, default: null },
    recordDate: { type: Date, default: null },
    paymentDate: { type: Date, default: null },
    source: { type: String, default: 'kobo' },
    raw: { type: mongoose.Schema.Types.Mixed },   // original record, so nothing is lost
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
// One event per symbol + key date + amount, so re-running never duplicates.
dividendSchema.index({ symbol: 1, market: 1, eventDate: 1, amount: 1 }, { unique: true });
const Dividend = mongoose.models.DividendEvent || mongoose.model('DividendEvent', dividendSchema);

// ---------- Helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Return the first field that exists on the record, trying several likely names.
function pick(rec, names) {
  for (const n of names) {
    if (rec[n] !== undefined && rec[n] !== null && rec[n] !== '') return rec[n];
  }
  return null;
}

function toDate(v) {
  if (v === null || v === undefined) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function toNumber(v) {
  if (v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
  return isNaN(n) ? null : n;
}

// Turn one provider record into our shape. Field names are guesses covering the
// common variants; run the probe script and edit the lists if yours differ.
function normalize(symbol, rec) {
  const exDate = toDate(pick(rec, ['ex_dividend_date', 'exDate', 'ex_date', 'exDividendDate', 'ex_dividend_date', 'exdate']));
  const recordDate = toDate(pick(rec, ['record_date', 'recordDate', 'qualificationDate', 'qualification_date', 'closureDate']));
  const paymentDate = toDate(pick(rec, ['pay_date', 'paymentDate', 'payment_date', 'payDate', 'paidDate']));
  const amount = toNumber(pick(rec, ['dividend_per_share', 'raw_amount_text', 'amount', 'dividend', 'dps']));
  const currency = pick(rec, ['currency']) || 'NGN';
  const type = pick(rec, ['type', 'dividendType', 'dividend_type', 'category']);   // provider sends none; stays null

  // The date the calendar will place the event on: first one available.
  const eventDate = exDate || paymentDate || recordDate;

  // The provider has no year field, so use the year of the event date.
  const year = eventDate ? eventDate.getUTCFullYear() : null;

  return { symbol, market: MARKET, amount, currency, type, year, exDate, recordDate, paymentDate, eventDate, raw: rec };
}

async function fetchDividends(symbol) {
  const key = process.env.KOBO_TERMINAL_API_KEY;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await axios.get(
        `https://koboterminal.com/api/ngxdata/dividends/${encodeURIComponent(symbol)}`,
        { headers: { 'X-API-Key': key }, timeout: 15000 }
      );
      return Array.isArray(res.data?.history) ? res.data.history : [];
    } catch (err) {
      const status = err.response?.status;
      if (status === 404) return [];                       // symbol unknown or has no dividends
      const retryable = !status || status === 429 || status >= 500;
      if (!retryable || attempt === MAX_RETRIES) throw err;
      await sleep(DELAY_MS * attempt * 2);                 // back off a bit more each time
    }
  }
  return [];
}

function loadSymbols(cliSymbols) {
  if (cliSymbols.length) return cliSymbols.map((s) => s.toUpperCase());
  const file = path.join(__dirname, 'symbols.txt');
  if (!fs.existsSync(file)) {
    throw new Error('No symbols given. Pass symbols as arguments or create scripts/symbols.txt (one ticker per line).');
  }
  return fs.readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s && !s.startsWith('#'));
}

// ---------- Main ----------
(async () => {
  if (!process.env.KOBO_TERMINAL_API_KEY) throw new Error('KOBO_TERMINAL_API_KEY is not set in backend/.env');

  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const symbols = [...new Set(loadSymbols(args.filter((a) => !a.startsWith('--'))))];

  if (!dryRun) {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
    await mongoose.connect(process.env.MONGODB_URI);
  }

  let totalSaved = 0;
  let totalSkipped = 0;
  const failed = [];

  for (let i = 0; i < symbols.length; i++) {
    const symbol = symbols[i];
    try {
      const history = await fetchDividends(symbol);
      const events = history.map((r) => normalize(symbol, r));
      const usable = events.filter((e) => e.eventDate);   // a calendar entry needs a date
      const skipped = events.length - usable.length;
      totalSkipped += skipped;

      if (!dryRun && usable.length) {
        const ops = usable.map((e) => ({
          updateOne: {
            filter: { symbol: e.symbol, market: e.market, eventDate: e.eventDate, amount: e.amount },
            update: { $set: { ...e, syncedAt: new Date() } },
            upsert: true,
          },
        }));
        await Dividend.bulkWrite(ops, { ordered: false });
      }

      totalSaved += usable.length;
      console.log(`[${i + 1}/${symbols.length}] ${symbol}: ${usable.length} saved, ${skipped} skipped (no date)`);
      if (dryRun && usable[0]) {
        console.log('   sample:', JSON.stringify({ ...usable[0], raw: undefined }));
        console.log('   sample raw:', JSON.stringify(usable[0].raw));
      }
    } catch (err) {
      failed.push(symbol);
      console.error(`[${i + 1}/${symbols.length}] ${symbol}: FAILED -`, err.response?.status || '', err.message);
    }
    if (i < symbols.length - 1) await sleep(DELAY_MS);
  }

  console.log('\nDone.');
  console.log(`Events saved: ${totalSaved}${dryRun ? ' (dry run, nothing written)' : ''}`);
  console.log(`Skipped (no usable date): ${totalSkipped}`);
  if (failed.length) console.log('Failed symbols:', failed.join(', '));

  if (!dryRun) await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});