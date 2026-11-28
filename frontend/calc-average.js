/* ============================================
   GAZE: AVERAGE COST (extends the Profit / Loss calculator)

   Load AFTER settings-extras.js:
   <script src="settings-extras.js"></script>
   <script src="calc-average.js"></script>

   Adds an "I already own this stock" switch under the
   calculator inputs. When it is on, the existing Shares
   and Buy price fields are the NEW purchase, and a
   combined-position card shows the new average price,
   total shares, break-even and profit or loss.

   It reads the existing fields (calcShares, calcBuy,
   calcSell, calcFee) and never changes them, so the
   original calculator keeps working exactly as before.
   ============================================ */

(function () {
    'use strict';

    const byId = id => document.getElementById(id);

    const fmt = value =>
        typeof formatNumber === 'function'
            ? formatNumber(value)
            : Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });

    function currentMarket() {
        const active = document.querySelector('[data-calc-market].active');
        return active ? active.dataset.calcMarket : 'NGX';
    }

    function marketHoldings() {
        if (typeof state === 'undefined' || !state.portfolio) return [];
        const market = currentMarket();

        return (state.portfolio.stocks || [])
            .filter(s => s.market === market);
    }

    function setResult(id, text, tone) {
        const el = byId(id);
        if (!el) return;

        el.textContent = text;
        el.classList.remove('positive', 'negative');
        if (tone) el.classList.add(tone);
    }


    /* ---------- Build the UI ---------- */

    function build() {

        const tab = byId('calculatorTab');
        if (!tab || byId('calcOwnGroup')) return false;

        const inputsGroup = tab.querySelector('.settings-group');
        const baseResults = tab.querySelector('.calc-results');

        if (!inputsGroup || !baseResults) return false;

        inputsGroup.insertAdjacentHTML('afterend', `
            <div class="settings-group" id="calcOwnGroup">

                <div class="settings-row floating-tools-setting-row">
                    <div class="settings-row-top">
                        <i class="fa-solid fa-scale-balanced settings-row-icon"></i>
                        <span class="settings-row-label">I already own this stock</span>
                    </div>

                    <label class="gaze-switch" aria-label="I already own this stock">
                        <input type="checkbox" id="calcOwnToggle">
                        <span class="gaze-switch-slider"></span>
                    </label>
                </div>

                <div id="calcOwnFields" style="display:none;">

                    <label class="settings-row" for="calcOwnPick">
                        <i class="fa-solid fa-briefcase settings-row-icon"></i>
                        <span class="settings-row-label">From my holdings</span>
                        <select id="calcOwnPick" class="settings-row-select"></select>
                    </label>

                    <label class="settings-row" for="calcOwnShares">
                        <i class="fa-solid fa-layer-group settings-row-icon"></i>
                        <span class="settings-row-label">Shares you own</span>
                        <input type="number" id="calcOwnShares" class="settings-row-input"
                               placeholder="0" inputmode="decimal" min="0">
                    </label>

                    <label class="settings-row" for="calcOwnAvg">
                        <i class="fa-solid fa-tag settings-row-icon"></i>
                        <span class="settings-row-label">Your average price</span>
                        <input type="number" id="calcOwnAvg" class="settings-row-input"
                               placeholder="0.00" inputmode="decimal" step="0.01" min="0">
                    </label>

                    <p class="form-hint calc-hint">
                        Shares and Buy price above are the new purchase you are considering.
                    </p>
                </div>
            </div>
        `);

        baseResults.insertAdjacentHTML('afterend', `
            <div id="calcOwnResults" style="display:none;">
                <p class="settings-section-label">Combined position</p>

                <div class="calc-results">
                    <div class="calc-result-row calc-main">
                        <span>New average price</span>
                        <strong id="calcOwnNewAvg">—</strong>
                    </div>
                    <div class="calc-result-row">
                        <span>Change in average</span>
                        <strong id="calcOwnAvgChange">—</strong>
                    </div>
                    <div class="calc-result-row">
                        <span>Total shares</span>
                        <strong id="calcOwnTotalShares">—</strong>
                    </div>
                    <div class="calc-result-row">
                        <span>Total invested</span>
                        <strong id="calcOwnTotalCost">—</strong>
                    </div>
                    <div class="calc-result-row">
                        <span>Break-even price</span>
                        <strong id="calcOwnBreakeven">—</strong>
                    </div>
                    <div class="calc-result-row">
                        <span>Profit / Loss at target</span>
                        <strong id="calcOwnProfit">—</strong>
                    </div>
                    <div class="calc-result-row">
                        <span>Return at target</span>
                        <strong id="calcOwnReturn">—</strong>
                    </div>
                    <div class="calc-result-row" id="calcOwnShareRow" style="display:none;">
                        <span>Share of portfolio (by cost)</span>
                        <strong id="calcOwnShare">—</strong>
                    </div>
                </div>

                <p class="form-hint calc-hint">
                    The fee applies to the new purchase and the sale. Your existing
                    average is used as you entered it. Averaging down only helps if the
                    stock recovers. Results are estimates, not financial advice.
                </p>
            </div>
        `);

        return true;
    }


    /* ---------- Holdings picker ---------- */

    function fillPicker() {

        const pick = byId('calcOwnPick');
        if (!pick) return;

        const previous = pick.value;
        const holdings = marketHoldings();

        pick.innerHTML =
            '<option value="">Enter manually</option>' +
            holdings.map(s => `
                <option value="${String(s.ticker).replace(/"/g, '&quot;')}">
                    ${String(s.ticker).replace(/</g, '&lt;')}
                </option>
            `).join('');

        // Keep the selection if that holding is still in this market
        pick.value = holdings.some(s => s.ticker === previous) ? previous : '';
    }

    function pickedHolding() {
        const pick = byId('calcOwnPick');
        if (!pick || !pick.value) return null;

        return marketHoldings().find(s => s.ticker === pick.value) || null;
    }

    function onPick() {

        const stock = pickedHolding();

        if (stock) {
            byId('calcOwnShares').value = Number(stock.quantity) || '';
            byId('calcOwnAvg').value = Number(stock.buyPrice) || '';
        }

        run();
    }


    /* ---------- Calculation ---------- */

    const OWN_RESULT_IDS = [
        'calcOwnNewAvg', 'calcOwnAvgChange', 'calcOwnTotalShares',
        'calcOwnTotalCost', 'calcOwnBreakeven', 'calcOwnProfit',
        'calcOwnReturn', 'calcOwnShare'
    ];

    function run() {

        const toggle = byId('calcOwnToggle');
        if (!toggle) return;

        const on = toggle.checked;

        byId('calcOwnFields').style.display = on ? '' : 'none';
        byId('calcOwnResults').style.display = on ? '' : 'none';

        if (!on) return;

        const cur = currentMarket() === 'US' ? '$' : '₦';

        const ownShares = parseFloat(byId('calcOwnShares').value);
        const ownAvg = parseFloat(byId('calcOwnAvg').value);
        const newShares = parseFloat(byId('calcShares')?.value);
        const newBuy = parseFloat(byId('calcBuy')?.value);
        const sell = parseFloat(byId('calcSell')?.value);
        const feePct = parseFloat(byId('calcFee')?.value);

        const fee =
            Number.isFinite(feePct) && feePct > 0
                ? Math.min(feePct, 99) / 100
                : 0;

        const shareRow = byId('calcOwnShareRow');

        if (!(ownShares > 0 && ownAvg > 0 && newShares > 0 && newBuy > 0)) {
            OWN_RESULT_IDS.forEach(id => setResult(id, '—'));
            shareRow.style.display = 'none';
            return;
        }

        const newCost = newShares * newBuy * (1 + fee);
        const totalCost = ownShares * ownAvg + newCost;
        const totalShares = ownShares + newShares;
        const newAvg = totalCost / totalShares;
        const breakEven = newAvg / (1 - fee);

        const avgChangePct = ((newAvg - ownAvg) / ownAvg) * 100;

        setResult('calcOwnNewAvg', `${cur}${fmt(newAvg)}`);

        setResult(
            'calcOwnAvgChange',
            `${avgChangePct > 0 ? '+' : avgChangePct < 0 ? '-' : ''}${Math.abs(avgChangePct).toFixed(2)}%`
        );

        setResult('calcOwnTotalShares', fmt(totalShares));
        setResult('calcOwnTotalCost', `${cur}${fmt(totalCost)}`);
        setResult('calcOwnBreakeven', `${cur}${fmt(breakEven)}`);

        // Profit / loss on the WHOLE position at the target price
        if (sell > 0) {

            const proceeds = totalShares * sell * (1 - fee);
            const profit = proceeds - totalCost;
            const pct = (profit / totalCost) * 100;

            const tone = profit > 0 ? 'positive' : profit < 0 ? 'negative' : null;
            const sign = profit > 0 ? '+' : profit < 0 ? '-' : '';

            setResult('calcOwnProfit', `${sign}${cur}${fmt(Math.abs(profit))}`, tone);
            setResult('calcOwnReturn', `${sign}${Math.abs(pct).toFixed(2)}%`, tone);

        } else {
            setResult('calcOwnProfit', '—');
            setResult('calcOwnReturn', '—');
        }

        // Portfolio share: only when a real holding is picked, so the
        // existing cost is not counted twice
        const stock = pickedHolding();

        if (stock) {

            const holdingsCost = marketHoldings().reduce(
                (sum, s) =>
                    sum + (Number(s.quantity) || 0) * (Number(s.buyPrice) || 0),
                0
            );

            const pickedCost =
                (Number(stock.quantity) || 0) * (Number(stock.buyPrice) || 0);

            const portfolioAfter = holdingsCost - pickedCost + totalCost;

            if (portfolioAfter > 0) {
                shareRow.style.display = '';
                setResult(
                    'calcOwnShare',
                    `${((totalCost / portfolioAfter) * 100).toFixed(1)}%`
                );
            } else {
                shareRow.style.display = 'none';
            }

        } else {
            shareRow.style.display = 'none';
        }
    }


    /* ---------- Wire up ---------- */

    function init() {

        if (!build()) return;

        fillPicker();

        byId('calcOwnToggle').addEventListener('change', () => {
            fillPicker();
            run();
        });

        byId('calcOwnPick').addEventListener('change', onPick);

        ['calcOwnShares', 'calcOwnAvg', 'calcShares', 'calcBuy', 'calcSell', 'calcFee']
            .forEach(id => {
                const el = byId(id);
                if (el) el.addEventListener('input', run);
            });

        // Switching market changes which holdings can be picked
        document.querySelectorAll('[data-calc-market]').forEach(btn => {
            btn.addEventListener('click', () => {
                fillPicker();
                run();
            });
        });

        // Holdings load after the page does, so refresh the list
        // each time the calculator is opened
        const tab = byId('calculatorTab');

        if (tab && typeof MutationObserver === 'function') {

            let wasActive = tab.classList.contains('active');

            new MutationObserver(() => {
                const isActive = tab.classList.contains('active');

                if (isActive && !wasActive) {
                    fillPicker();
                    run();
                }

                wasActive = isActive;
            }).observe(tab, { attributes: true, attributeFilter: ['class'] });
        }

        run();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
