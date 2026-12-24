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
            
            el.innerHTML = `
                <div style="font-size:28px;font-weight:700">You are ${r.percent.toFixed(1)}% free</div>
                <div>Your money would last <strong>${have}</strong></div>
                <div style="margin-top:10px">
                    ${data.stocksValue ? `<div>Stocks: ${naira(data.stocksValue)}${change}</div>` : ''}
                    <div>Savings: ${naira(savings)}</div>
                </div>
                ${next ? `<div style="margin-top:10px">Next: ${span(next)}. <strong>${naira(Math.ceil(next * spend - r.saved))}</strong> to go.</div>` : ''}
                <div data-div style="margin-top:10px"></div>
                ${skipped ? `<small>Not counted (no price): ${skipped}</small>` : ''}
                <details style="margin-top:8px"><summary>How is this worked out?</summary>
                    <div>Months: your money ÷ monthly spending of ${naira(spend)}.</div>
                    <div>Freedom: your money ÷ ${naira(r.target)}. At ${rate}% a year after inflation, that amount could cover your spending. It is an estimate, not a promise.</div>
                </details>
                ${button('Update')}`;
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
    
    document.querySelectorAll('.tab-btn[data-tab="home"]')
        .forEach(b => b.addEventListener('click', load));
    if (window.GazeAuth) window.GazeAuth.ready.then(load, load);
    else load();
})();