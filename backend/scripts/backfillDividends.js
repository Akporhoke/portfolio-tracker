/**
 * backend/scripts/backfillDividends.js
 *
 * Fills the Dividend calendar by reusing your existing services:
 * refreshOne() -> syncSymbol() -> Dividend model (deduped by rowHash).
 * It also writes DividendRequestLog and DividendSyncState, so the
 * scheduler's daily budget stays accurate.
 *
 * Usage (run from backend/):
 *   node scripts/backfillDividends.js              -> NGX symbols that are due
 *   node scripts/backfillDividends.js --force      -> treat every NGX symbol as due
 *   node scripts/backfillDividends.js --limit 40   -> stop after 40 requests
 *   node scripts/backfillDividends.js --status     -> only print the status, make no requests
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Stock = require('../models/Stock');
const Dividend = require('../models/Dividend');
const DividendSyncState = require('../models/DividendSyncState');
const { refreshOne, getDividendStatus } = require('../services/dividendScheduler');

const MARKET = 'NGX';
const GAP_MS = 7000;            // same gap the scheduler uses for Kobo
const DEFAULT_LIMIT = 80;       // same as the scheduler's scheduledCap

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readArgs() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--limit');
  const limit = i !== -1 && parseInt(args[i + 1], 10) > 0 ? parseInt(args[i + 1], 10) : DEFAULT_LIMIT;
  return { force: args.includes('--force'), statusOnly: args.includes('--status'), limit };
}

async function printStatus(label) {
  const s = await getDividendStatus();
  const m = s.markets[MARKET];
  console.log(`\n--- ${label} ---`);
  console.log('Kobo requests in last 24h:', m.requestsLast24h, `(scheduled cap ${m.scheduledCeiling}, hard cap ${m.hardCeiling})`);
  console.log('Symbols due now:', m.dueNow);
  console.log('By sync status:', JSON.stringify(m.bySyncStatus));
  console.log('Scheduler last run in this process:', s.lastRunAt || 'never (normal for a script)');

  const today = new Date().toISOString().slice(0, 10);
  const total = await Dividend.countDocuments({ market: MARKET });
  const upcoming = await Dividend.countDocuments({ market: MARKET, exDividendDate: { $gte: today } });
  const latest = await Dividend.findOne({ market: MARKET }).sort({ exDividendDate: -1 }).select('symbol exDividendDate').lean();
  console.log(`Dividend records (NGX): ${total}, upcoming ex-dates: ${upcoming}`);
  console.log('Latest ex-date in database:', latest ? `${latest.symbol} ${latest.exDividendDate}` : 'none');
}

(async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  if (!process.env.KOBO_TERMINAL_API_KEY) throw new Error('KOBO_TERMINAL_API_KEY is not set');
  await mongoose.connect(process.env.MONGODB_URI);

  const { force, statusOnly, limit } = readArgs();
  await printStatus('Before');
  if (statusOnly) { await mongoose.disconnect(); return; }

  // Same symbol source as the scheduler
  const stocks = await Stock.find({ market: MARKET, active: true }).select('ticker').lean();
  const tickers = [...new Set(stocks.map((s) => String(s.ticker).toUpperCase()))];
  console.log(`\nNGX symbols in Stock collection: ${tickers.length}`);
  if (!tickers.length) throw new Error('No active NGX stocks found, so there is nothing to sync');

  // Decide which symbols to request
  const states = await DividendSyncState.find({ market: MARKET, symbol: { $in: tickers } }).lean();
  const byRoot = new Map(states.map((s) => [s.symbol, s]));
  const now = Date.now();

  let todo = tickers.filter((t) => {
    const st = byRoot.get(t);
    return force || !st || new Date(st.nextCheckAt).getTime() <= now;
  });

  // Never-checked symbols first, then the ones checked longest ago
  const lastOk = (t) => {
    const st = byRoot.get(t);
    return st && st.lastSuccessAt ? new Date(st.lastSuccessAt).getTime() : 0;
  };
  todo.sort((a, b) => lastOk(a) - lastOk(b));
  todo = todo.slice(0, limit);
  console.log(`Requesting ${todo.length} symbols${force ? ' (forced)' : ''}, ${GAP_MS / 1000}s apart. This takes about ${Math.ceil((todo.length * GAP_MS) / 60000)} minutes.\n`);

  let ok = 0, failed = 0, newRecords = 0;
  for (let i = 0; i < todo.length; i++) {
    const symbol = todo[i];
    try {
      const r = await refreshOne(symbol, MARKET);
      if (r.ok) {
        ok++;
        newRecords += r.upserted || 0;
        console.log(`[${i + 1}/${todo.length}] ${symbol}: fetched ${r.fetched}, new ${r.upserted}, updated ${r.modified}`);
      } else {
        failed++;
        console.error(`[${i + 1}/${todo.length}] ${symbol}: FAILED - ${r.error}`);
        if (r.fatal) { console.error('Stopping: key, plan or rate-limit problem (HTTP ' + r.code + ').'); break; }
      }
    } catch (err) {
      if (err.budget) { console.error('Stopping: daily request budget exhausted. Run again tomorrow.'); break; }
      failed++;
      console.error(`[${i + 1}/${todo.length}] ${symbol}: ERROR - ${err.message}`);
    }
    if (i < todo.length - 1) await sleep(GAP_MS);
  }

  console.log(`\nDone. Succeeded: ${ok}, failed: ${failed}, new dividend records: ${newRecords}`);
  await printStatus('After');
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});