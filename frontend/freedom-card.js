// Freedom Number card. Load AFTER app.js (uses API_BASE, state, showToast, formatNumber, escapeHtml).
(() => {
    let data = null;
    const naira = n => `₦${formatNumber(n)}`;
    const url = () => `${API_BASE}/freedom/${state.userId}`;
    
    function card() {
        let el = document.getElementById('freedomCard');
        if (el) return el;
        const home = document.getElementById('homeTab');
        if (!home) return null;
        el = document.createElement('div');
        el.id = 'freedomCard';
        el.style.cssText = 'background:var(--bg-card);box-shadow:var(--shadow-sm);border-radius:12px;padding:16px;margin-bottom:16px';
        home.prepend(el);
        return el;
    }
    
    const button = label =>
        `<button type="button" data-act="edit" style="margin-top:10px;padding:10px 14px;border:0;border-radius:10px;background:var(--primary);color:#fff;font:inherit;font-weight:600">${label}</button>`;
    
    const STEPS = [1, 3, 6, 12, 24, 36, 60, 120, 240];
    const span = m => m < 12 ? `${m} month${m === 1 ? '' : 's'}` :
        `${Math.floor(m / 12)} year${m < 24 ? '' : 's'}`;
    
    function show() {
        const el = card();
        if (!el) return;
        const r = data && data.result;
        
        if (!r) {
            el.innerHTML = `<strong>How free are you?</strong>
                <div>See how much of your bills your money can already cover.</div>${button('Find out')}`;
        } else {
            const spend = data.profile.monthlySpend;
            const savings = data.profile.outsideSavings || 0;
            const months = r.saved / spend;
            const next = STEPS.find(m => m > months);
            const have = months >= 1 ? span(Math.floor(months)) : `${Math.floor(months * 30)} days`;
            const gain = data.stocksGain;
            const change = gain ? ` (${gain > 0 ? 'up' : 'down'} ${naira(Math.abs(gain))} since you bought)` : '';
            const skipped = data.missingPrices.map(escapeHtml).join(', ');
            const rate = Math.round(data.profile.rate * 1000) / 10;
            
            const prev = [...STEPS].reverse().find(m => m <= months) || 0;
            const fill = next ? Math.max(1, (months - prev) / (next - prev) * 478) : 478;
            const big = months >= 24 ? Math.floor(months / 12) : months >= 1 ? Math.floor(months) : Math.floor(months * 30);
            const unit = months >= 24 ? 'years covered' : months >= 1 ? `month${big === 1 ? '' : 's'} covered` : 'days covered';
            
            el.innerHTML = `
                <div style="background:#063F3A;border-radius:14px;padding:18px;color:#fff;text-align:center">
                    <div style="display:flex;justify-content:space-between;font-size:14px">
                        <span>Your freedom</span><span>${r.percent.toFixed(1)}% free</span>
                    </div>
                    <svg viewBox="0 0 200 190" style="width:100%;max-width:260px" role="img" aria-label="${have} of bills covered">
                        <circle cx="100" cy="95" r="76" fill="none" stroke="#14574f" stroke-width="14"/>
                        <circle cx="100" cy="95" r="76" fill="none" stroke="#8BE5B9" stroke-width="14" stroke-linecap="round"
                            stroke-dasharray="${fill} 478" transform="rotate(-90 100 95)"/>
                        <text x="100" y="100" text-anchor="middle" fill="#fff" font-size="54">${big}</text>
                        <text x="100" y="126" text-anchor="middle" fill="#cfe9e3" font-size="15">${unit}</text>
                    </svg>
                    ${next ? `<div style="font-size:18px;font-weight:600">${naira(Math.ceil(next * spend - r.saved))} to reach ${span(next)}</div>` : ''}
                    <div data-div style="margin-top:10px"></div>
                    ${skipped ? `<small>Not counted (no price): ${skipped}</small>` : ''}
                    <details style="margin-top:10px"><summary>Details</summary>
                        ${data.stocksValue ? `<div>Stocks: ${naira(data.stocksValue)}${change}</div>` : ''}
                        <div>Savings: ${naira(savings)}</div>
                        <div>Months: your money ÷ ${naira(spend)} a month.</div>
                        <div>% free: your money ÷ ${naira(r.target)}, assuming ${rate}% a year after inflation. An estimate, not a promise.</div>
                    </details>
                    ${button('Update')}
                </div>`;
        }
        el.querySelector('[data-act="edit"]').onclick = edit;
        if (r) loadDividends(el);
    }
    
    const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    
    async function loadDividends(el) {
        try {
            const res = await fetch(`${url()}/upcoming`);
            if (!res.ok) return;
            const { today, items } = await res.json();
            const box = el.querySelector('[data-div]');
            if (!box || !items.length) return;
            
            const line = i => {
                const money = `${i.currency === 'USD' ? '$' : '₦'}${formatNumber(i.amount)}`;
                const when = !i.paymentDate ? '(date not announced)' :
                    i.paymentDate === today ? 'due today' : `on ${day(i.paymentDate)}`;
                const hold = i.holdUntil ? `, if you still hold on ${day(i.holdUntil)}` : '';
                return `<div>${escapeHtml(i.symbol)}: about <strong>${money}</strong> ${when}${hold}</div>`;
            };
            const rest = items.slice(1);
            box.innerHTML = `<small>Coming up (expected, after estimated tax)</small>${line(items[0])}` +
                (rest.length ? `<details><summary>${rest.length} more</summary>${rest.map(line).join('')}</details>` : '');
        } catch (e) {
            console.error('[freedom] dividends', e);
        }
    }
    
    function edit() {
        const el = card();
        const p = (data && data.profile) || {};
        const field = (name, label, value) =>
            `<label style="display:block;margin-bottom:10px">${label}
             <input name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${value ?? ''}"
              style="display:block;width:100%;box-sizing:border-box;padding:10px;font:inherit"></label>`;
        
        el.innerHTML = `
            ${field('monthlySpend', 'What do you spend in a month? (₦)', p.monthlySpend)}
            ${field('outsideSavings', 'Savings outside Gaze (₦)', p.outsideSavings ?? 0)}
            ${button('Save').replace('"edit"', '"save"')}`;
        
        el.querySelector('[data-act="save"]').onclick = async () => {
            const read = n => Number(el.querySelector(`[name="${n}"]`).value);
            const body = {
                monthlySpend: read('monthlySpend'),
                outsideSavings: read('outsideSavings')
            };
            try {
                const res = await fetch(url(), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) return showToast(json.error || `Could not save (${res.status})`, 'error');
                data = json;
                show();
            } catch (e) {
                showToast('Network error. Try again.', 'error');
            }
        };
    }
    
    async function load() {
        const el = card();
        if (!el) return;
        data = null;
        if (!window.GazeAuth?.getUser()) { el.innerHTML = '';
            el.style.display = 'none'; return; }
        el.style.display = '';
        try {
            const res = await fetch(url());
            if (!res.ok) throw new Error(res.status);
            data = await res.json();
            show();
        } catch (e) {
            el.textContent = `Freedom Number could not load (${e.message})`;
        }
    }
    
    // ---- Per-stock history inside the NGX / US portfolio popup ----
    const cash = (currency, n) => `${currency === 'USD' ? '$' : '₦'}${formatNumber(n)}`;
    const fullDay = d => new Date(`${d}T12:00:00`)
        .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    
    function heldFor(start, today) {
        const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(start)) / 86400000));
        if (days < 31) return plural(days, 'day');
        const months = Math.floor(days / 30.44) || 1;
        if (months < 12) return plural(months, 'month');
        const rest = months % 12;
        return plural(Math.floor(months / 12), 'year') + (rest ? ` ${plural(rest, 'month')}` : '');
    }
    
    async function addHistory(market) {
        try {
            const res = await fetch(`${url()}/holdings`);
            if (!res.ok) return;
            const { today, items } = await res.json();
            const rows = document.querySelectorAll('#marketStockList .stock-item');
            const stocks = (state.portfolio.stocks || []).filter(s => s.market === market);
            
            stocks.forEach((stock, i) => {
                const h = items.find(x => x.ticker === stock.ticker && x.market === market);
                const info = rows[i] && rows[i].querySelector('.stock-info');
                if (!h || !info || info.querySelector('[data-history]')) return;
                
                const box = document.createElement('div');
                box.dataset.history = '1';
                box.style.cssText = 'font-size:12px;margin-top:6px';
                const paid = h.paid.map(p => cash(p.currency, p.amount)).join(' + ');
                
                box.innerHTML = `
                    <div>${h.userGaveDate ? 'Held' : 'In Gaze for'} ${heldFor(h.start, today)}</div>
                    ${paid ? `<div>Dividends: about ${paid}${h.recordsFrom ? ` (records from ${fullDay(h.recordsFrom)})` : ''}</div>` : ''}
                    ${h.next ? `<div>Next: about ${cash(h.next.currency, h.next.amount)}${h.next.paymentDate ? ` on ${fullDay(h.next.paymentDate)}` : ''}</div>` : ''}
                    <button type="button" style="border:0;background:none;padding:4px 0;color:var(--primary);font:inherit;text-decoration:underline">
                        ${h.userGaveDate ? 'Change buy date' : 'When did you buy it?'}</button>`;
                
                // keep taps here from opening the stock popup behind
                box.onclick = e => e.stopPropagation();
                
                box.querySelector('button').onclick = e => {
                    const input = document.createElement('input');
                    input.type = 'date';
                    input.max = today;
                    input.min = '1990-01-01';
                    input.style.cssText = 'display:block;width:100%;padding:8px;font:inherit';
                    const save = document.createElement('button');
                    save.type = 'button';
                    save.textContent = 'Save date';
                    e.target.replaceWith(input, save);
                    
                    save.onclick = async () => {
                        if (!input.value) return showToast('Pick a date', 'warning');
                        try {
                            const out = await fetch(`${url()}/bought`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ ticker: stock.ticker, market, boughtOn: input.value })
                            });
                            if (!out.ok) return showToast('Could not save the date', 'error');
                            window.renderMarketStockList(market);
                            load();
                        } catch (err) {
                            showToast('Network error. Try again.', 'error');
                        }
                    };
                };
                info.appendChild(box);
            });
        } catch (err) {
            console.error('[freedom] history', err);
        }
    }
    
    const originalList = window.renderMarketStockList;
    if (originalList) {
        window.renderMarketStockList = market => {
            originalList(market);
            addHistory(market);
        };
    }
    
    document.querySelectorAll('.tab-btn[data-tab="home"]')
        .forEach(b => b.addEventListener('click', load));
    if (window.GazeAuth) window.GazeAuth.ready.then(load, load);
    else load();
})();