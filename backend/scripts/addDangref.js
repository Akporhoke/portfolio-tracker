try { require('dotenv').config(); } catch (e) {}
const mongoose = require('mongoose');
const Stock = require('../models/Stock');

const TICKER = 'DANGREF'; // confirm the exact NGX symbol first

async function run() {
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI;

    if (!uri) {
        console.log('[Seed] No database URI found, skipping');
        return;
    }

    await mongoose.connect(uri);

    await Stock.updateOne(
        { ticker: TICKER, market: 'NGX' },
        {
            $set: {
                ticker: TICKER,
                market: 'NGX',
                name: 'Dangote Refinery',
                aliases: ['dangote refinery', 'dangote', 'dangref'],
                sector: 'Oil & Gas',
                active: true
            }
        },
        { upsert: true }
    );

    console.log(`[Seed] ${TICKER} ready`);
    await mongoose.disconnect();
}

run()
    .catch(err => console.error('[Seed] failed:', err.message))
    .finally(() => process.exit(0));