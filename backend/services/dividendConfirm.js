// Second-source check for dividend amounts.
// To add one later, push an async function into PROVIDERS:
//     async record => amountPerShare (number), or null if it doesn't know
// It should read cached data or cache its answers, to protect your quota.
const PROVIDERS = [];

// 'confirmed' | 'mismatch' | 'unchecked'. A failing provider never breaks the card.
async function confirmDividend(record) {
    let result = 'unchecked';
    for (const provider of PROVIDERS) {
        try {
            const amount = await Promise.race([
                provider(record),
                new Promise(resolve => setTimeout(resolve, 3000, null).unref())
            ]);
            if (!(amount > 0)) continue;
            if (Math.abs(amount - record.dividendPerShare) > 0.001) return 'mismatch';
            result = 'confirmed';
        } catch (error) {
            console.error('[dividendConfirm]', record.symbol, error.message);
        }
    }
    return result;
}

module.exports = { confirmDividend };
