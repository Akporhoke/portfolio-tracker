/* ============================================
   MARKET SCREEN (full-screen NGX / US portfolio)
   Load AFTER app.js:
   <script src="market-screen.js"></script>

   Replaces openMarketModal and renderMarketStockList.
   Layout: amount > top movers > holdings > buttons > news.
   ============================================ */

let marketScreenMarket = null;   // 'NGX' | 'US' while the screen is open
let marketScreenSort = 'value';  // value | return | az
let marketScreenOpenRow = null;  // ticker whose action row is open
let marketScreenShowSold = false; // sold history expanded on this screen


/* ---------- Styles ---------- */

function ensureMarketScreenStyles() {
    if (document.getElementById('marketScreenStyles')) return;

    const style = document.createElement('style');
    style.id = 'marketScreenStyles';
    style.textContent = `
        .ms-screen {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 5000;
            flex-direction: column;
            background: var(--ms-bg, #fff);
            color: var(--ms-fg, #111);
        }
        .ms-screen.active { display: flex; }

        /* Floating Tools stay reachable while this screen is open.
           Stays below the app's popups (they sit at 9999 and up). */
        body:has(#marketScreen.active) #floatingToolsSphere {
            z-index: 5100 !important;
        }

        .ms-top {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: calc(env(safe-area-inset-top, 0px) + 12px) 16px 8px;
        }
        .ms-back {
            width: 40px;
            height: 40px;
            border: 0;
            border-radius: 50%;
            background: rgba(128, 128, 128, 0.18);
            color: inherit;
            font-size: 16px;
            cursor: pointer;
        }
        .ms-title { margin: 0; font-size: 16px; font-weight: 600; }
        .ms-status { margin: 0; font-size: 12px; opacity: 0.65; }

        .ms-body {
            flex: 1;
            overflow-y: auto;
            padding: 0 16px 120px;
            -webkit-overflow-scrolling: touch;
        }

        /* Amount */
        .ms-amount { padding: 18px 0 22px; text-align: center; }
        .ms-amount-value {
            margin: 0;
            font-size: 48px;
            font-weight: 700;
            letter-spacing: -0.02em;
            line-height: 1.1;
        }
        .ms-amount-return { margin: 6px 0 0; font-size: 15px; font-weight: 600; }
        .ms-amount-sub { margin: 4px 0 0; font-size: 13px; opacity: 0.65; }

        .ms-positive { color: #22c55e; }
        .ms-negative { color: #ef4444; }

        /* Section heads */
        .ms-section-head {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin: 20px 0 10px;
        }
        .ms-section-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
        .ms-section-head small { font-size: 12px; opacity: 0.6; }
        .ms-sort {
            padding: 6px 10px;
            border-radius: 999px;
            border: 1px solid rgba(128, 128, 128, 0.35);
            background: transparent;
            color: inherit;
            font: inherit;
            font-size: 12px;
        }

        /* Top movers */
        .ms-movers {
            display: flex;
            gap: 10px;
            overflow-x: auto;
            padding-bottom: 4px;
            scrollbar-width: none;
        }
        .ms-movers::-webkit-scrollbar { display: none; }
        .ms-mover {
            flex: 0 0 auto;
            min-width: 112px;
            padding: 10px 12px;
            border-radius: 12px;
            border: 1px solid rgba(128, 128, 128, 0.25);
        }
        .ms-mover p { margin: 0; }
        .ms-mover-ticker { font-size: 13px; font-weight: 600; }
        .ms-mover-pct { margin-top: 2px !important; font-size: 15px; font-weight: 700; }

        /* Holdings */
        .ms-list { display: flex; flex-direction: column; }
        .ms-row {
            border-bottom: 1px solid rgba(128, 128, 128, 0.2);
        }
        .ms-row-main {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px 0;
            cursor: pointer;
        }
        /* Rows reuse the app's stock-item classes so logos.js finds them;
           this strips the card look those classes add elsewhere */
        .ms-row-main.stock-item {
            background: none;
            border: 0;
            box-shadow: none;
            border-radius: 0;
            margin: 0;
            padding: 12px 0;
        }
        .ms-row-main .stock-avatar { flex-shrink: 0; }

        /* Sold history */
        .ms-sold { margin-top: 6px; }
        .ms-sold-summary { margin: 0 0 6px; font-size: 13px; opacity: 0.75; }
        .ms-sold-item {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            padding: 12px 0;
            border-bottom: 1px solid rgba(128, 128, 128, 0.2);
        }
        .ms-sold-item p { margin: 0; }
        .ms-sold-item { align-items: center; }
        /* Same card-look reset as the holdings rows (keeps logos.js happy) */
        .ms-sold-item.stock-item {
            background: none;
            border: 0;
            border-bottom: 1px solid rgba(128, 128, 128, 0.2);
            box-shadow: none;
            border-radius: 0;
            margin: 0;
            padding: 12px 0;
        }
        .ms-sold-item .stock-avatar { flex-shrink: 0; }
        .ms-sold-item .ms-sold-right { text-align: right; flex-shrink: 0; }
        .ms-row-info { flex: 1; min-width: 0; }
        .ms-row-info p { margin: 0; }
        .ms-row-ticker { font-size: 15px; font-weight: 600; }
        .ms-row-sub { font-size: 12px; opacity: 0.65; margin-top: 2px !important; }
        .ms-row-right { text-align: right; flex-shrink: 0; }
        .ms-row-right p { margin: 0; }
        .ms-row-value { font-size: 15px; font-weight: 600; }
        .ms-row-return { font-size: 12px; font-weight: 600; margin-top: 2px !important; }

        .ms-row-actions { display: none; gap: 8px; padding: 0 0 12px; }
        .ms-row.open .ms-row-actions { display: flex; }
        .ms-row-actions button {
            flex: 1;
            padding: 10px 6px;
            border-radius: 10px;
            border: 1px solid rgba(128, 128, 128, 0.35);
            background: transparent;
            color: inherit;
            font: inherit;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
        }
        .ms-row-actions .ms-act-sell { border-color: #ef4444; color: #ef4444; }

        /* Buttons */
        .ms-buttons { display: flex; gap: 10px; margin-top: 18px; }
        .ms-buttons button {
            flex: 1;
            padding: 13px;
            border-radius: 12px;
            font: inherit;
            font-weight: 600;
            font-size: 14px;
            cursor: pointer;
        }
        .ms-btn-add { border: 0; background: #22c55e; color: #fff; }
        .ms-btn-sold {
            border: 1px solid rgba(128, 128, 128, 0.4);
            background: transparent;
            color: inherit;
        }

        /* News */
        .ms-news-item {
            padding: 12px 0;
            border-bottom: 1px solid rgba(128, 128, 128, 0.2);
        }
        .ms-news-item a { color: inherit; text-decoration: none; }
        a.ms-news-item { display: block; color: inherit; text-decoration: none; }
        .ms-news-item p { margin: 0; }
        .ms-news-title { font-size: 14px; font-weight: 600; line-height: 1.35; }
        .ms-news-meta { font-size: 12px; opacity: 0.6; margin-top: 4px !important; }
        .ms-news-empty { font-size: 13px; opacity: 0.6; margin: 0; }
        .ms-news-more {
            margin-top: 12px;
            padding: 0;
            border: 0;
            background: none;
            color: #22c55e;
            font: inherit;
            font-weight: 600;
            font-size: 14px;
            cursor: pointer;
        }

        .ms-empty { text-align: center; padding: 40px 0; opacity: 0.7; }

        /* News row with thumbnail */
        .ms-news-row { display: flex; gap: 12px; align-items: flex-start; }
        .ms-news-text { flex: 1; min-width: 0; }
        .ms-news-thumb {
            width: 72px;
            height: 72px;
            border-radius: 10px;
            object-fit: cover;
            flex-shrink: 0;
            background: rgba(128, 128, 128, 0.2);
        }

        /* Headline 2: faded + blurred, See more resting on it */
        .ms-news-fade {
            position: relative;
            max-height: 112px;
            overflow: hidden;
            cursor: pointer;
        }
        .ms-news-fade .ms-news-item { border-bottom: 0; }
        .ms-news-blur {
            position: absolute;
            inset: 0;
            -webkit-backdrop-filter: blur(6px);
            backdrop-filter: blur(6px);
            -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 75%);
            mask-image: linear-gradient(to bottom, transparent 0%, #000 75%);
            pointer-events: none;
        }
        .ms-news-fade::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(to bottom, transparent 5%, var(--ms-bg, #fff) 92%);
            pointer-events: none;
        }
        .ms-news-pill {
            position: absolute;
            left: 50%;
            bottom: 10px;
            transform: translateX(-50%);
            z-index: 2;
            padding: 9px 22px;
            border-radius: 999px;
            border: 1px solid rgba(128, 128, 128, 0.4);
            background: var(--ms-bg, #fff);
            color: inherit;
            font: inherit;
            font-weight: 600;
            font-size: 14px;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
            cursor: pointer;
        }
    `;
    document.head.appendChild(style);
}


/* ---------- News (uses your existing /api/news endpoint) ---------- */

const marketNewsCache = {};              // market -> { items, at, loading }
const MS_NEWS_FRESH_MS = 5 * 60 * 1000;

function msSafeHref(value) {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:' || !url.hostname ||
            url.username || url.password) return null;
        return url.href;
    } catch (e) {
        return null;
    }
}

function msTimeAgo(timestamp) {
    const mins = Math.max(1, Math.round((Date.now() - timestamp) / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
}

// The news tab's name, read from the page (news.js lives inside it)
function msNewsTabName() {
    const list = document.getElementById('news-list');
    const tab = list && list.closest('.tab-content');
    return tab && tab.id ? tab.id.replace(/Tab$/, '') : 'news';
}

async function msFetchNews(tickers) {
    const params = new URLSearchParams({ limit: '20' });
    if (tickers.length) params.set('tickers', tickers.join(','));

    const res = await fetchWithTimeout(
        `${API_BASE}/news?${params.toString()}`,
        { credentials: 'omit', headers: { Accept: 'application/json' } },
        10000
    );

    if (!res.ok) throw new Error(`News ${res.status}`);

    const data = await res.json();

    return (Array.isArray(data.items) ? data.items : [])
        .filter(a =>
            a &&
            typeof a.title === 'string' &&
            msSafeHref(a.url) &&
            msSafeHref(a.image)
        );
}

async function msLoadNews(market) {

    const entry = marketNewsCache[market] ||
        (marketNewsCache[market] = { items: null, at: 0, loading: false });

    if (entry.loading) return;
    if (entry.items && Date.now() - entry.at < MS_NEWS_FRESH_MS) return;

    entry.loading = true;

    try {

        // News about the stocks you hold in this market first
        const tickers = msHoldings(market)
            .map(r => String(r.stock.ticker).toUpperCase())
            .filter(t => /^[A-Z0-9]{1,15}$/.test(t))
            .slice(0, 20);

        let items = tickers.length ? await msFetchNews(tickers) : [];

        // Not enough? top up with general market news
        if (items.length < 3) {
            const general = await msFetchNews([]);
            const ids = new Set(items.map(a => a.id));
            items = items.concat(general.filter(a => !ids.has(a.id)));
        }

        entry.items = items.slice(0, 3);
        entry.at = Date.now();

    } catch (err) {
        console.error('[Market screen] news failed:', err);
        entry.items = entry.items || [];
        entry.at = Date.now() - MS_NEWS_FRESH_MS + 30000;  // retry in 30s
    } finally {
        entry.loading = false;
    }

    const screen = document.getElementById('marketScreen');

    if (screen && screen.classList.contains('active') &&
        marketScreenMarket === market) {
        renderMarketScreen();
    }
}

function msNewsItemHtml(n, asLink) {

    const href = msSafeHref(n.url);
    const img = msSafeHref(n.image);

    const meta =
        escapeHtml(String(n.source || 'News')) +
        (n.publishedAt ? ' · ' + msTimeAgo(Number(n.publishedAt)) : '');

    const inner = `
        <div class="ms-news-row">
            <div class="ms-news-text">
                <p class="ms-news-title">${escapeHtml(n.title)}</p>
                <p class="ms-news-meta">${meta}</p>
            </div>
            ${img
                ? `<img class="ms-news-thumb" src="${escapeHtml(img)}" alt=""
                        loading="lazy" decoding="async" referrerpolicy="no-referrer">`
                : ''}
        </div>
    `;

    return asLink
        ? `<a class="ms-news-item" href="${escapeHtml(href)}" target="_blank"
              rel="noopener noreferrer nofollow">${inner}</a>`
        : `<div class="ms-news-item">${inner}</div>`;
}

function msNewsSectionHtml(market) {

    const entry = marketNewsCache[market];
    const news = (entry && entry.items) || [];

    let body;

    if (!entry || entry.items === null) {
        body = '<p class="ms-news-empty">Loading headlines…</p>';

    } else if (news.length === 0) {
        body = '<p class="ms-news-empty">No headlines right now.</p>';

    } else if (news.length === 1) {
        body = msNewsItemHtml(news[0], true) + `
            <button type="button" class="ms-news-more" data-action="news">
                See more
            </button>`;

    } else {
        // Every headline in full except the last: that one is faded and
        // blurred with the See more button resting on it
        const lead = news.slice(0, -1);
        const last = news[news.length - 1];

        body = lead.map(n => msNewsItemHtml(n, true)).join('') + `
            <div class="ms-news-fade" data-action="news">
                ${msNewsItemHtml(last, false)}
                <div class="ms-news-blur"></div>
                <button type="button" class="ms-news-pill" data-action="news">
                    See more
                </button>
            </div>`;
    }

    return `
        <div class="ms-section-head">
            <h3>News</h3>
        </div>
        ${body}
    `;
}


/* ---------- Helpers ---------- */

function msHoldings(market) {
    return (state.portfolio.stocks || [])
        .filter(s => s.market === market)
        .map(s => {
            const qty = Number(s.quantity) || 0;
            const buy = Number(s.buyPrice) || 0;
            const price = Number(s.currentPrice);
            const hasPrice = Number.isFinite(price);

            return {
                stock: s,
                qty,
                buy,
                price,
                hasPrice,
                value: hasPrice ? price * qty : 0,
                cost: buy * qty,
                returnPct: hasPrice && buy > 0 ? ((price - buy) / buy) * 100 : 0
            };
        });
}

const msSigned = n => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
const msClass = n => (n >= 0 ? 'ms-positive' : 'ms-negative');


/* ---------- Theme: copy the app's real colors (light or dark) ---------- */

function msApplyTheme(screen) {

    const isClear = c =>
        !c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)';

    // Walk from the page content up to <html> and take the first real background
    const start =
        document.querySelector('.tab-content.active') || document.body;

    let bg = '';

    for (let el = start; el; el = el.parentElement) {
        const c = getComputedStyle(el).backgroundColor;
        if (!isClear(c)) { bg = c; break; }
    }

    const fg = getComputedStyle(document.body).color;

    screen.style.setProperty('--ms-bg', bg || '#fff');
    screen.style.setProperty('--ms-fg', fg || '#111');
}


/* ---------- Open / close ---------- */

function openMarketModal(market) {

    ensureMarketScreenStyles();

    let screen = document.getElementById('marketScreen');

    if (!screen) {
        screen = document.createElement('div');
        screen.id = 'marketScreen';
        screen.className = 'ms-screen';
        document.body.appendChild(screen);

        screen.addEventListener('click', onMarketScreenClick);

        // A broken thumbnail disappears so the headline stays text-only
        screen.addEventListener('error', e => {
            if (e.target.classList &&
                e.target.classList.contains('ms-news-thumb')) {
                e.target.remove();
            }
        }, true);
        screen.addEventListener('change', e => {
            if (e.target.matches('.ms-sort')) {
                marketScreenSort = e.target.value;
                renderMarketScreen();
            }
        });
    }

    marketScreenMarket = market;
    marketScreenOpenRow = null;
    marketScreenShowSold = false;

    renderMarketScreen();
    msLoadNews(market);

    screen.classList.add('active');
    trackModalOpen('marketScreen');   // Back button closes it
}

function closeMarketScreen() {
    const screen = document.getElementById('marketScreen');
    if (screen) screen.classList.remove('active');
    trackModalClose('marketScreen');
}


/* ---------- Render ---------- */

function renderMarketScreen() {

    const screen = document.getElementById('marketScreen');
    if (!screen || !marketScreenMarket) return;

    msApplyTheme(screen);

    const market = marketScreenMarket;
    const sign = market === 'US' ? '$' : '₦';
    const name = market === 'US' ? 'US Portfolio' : 'NGX Portfolio';

    const rows = msHoldings(market);

    // Keep the scroll position when the screen refreshes itself
    const oldBody = screen.querySelector('.ms-body');
    const scrollTop = oldBody ? oldBody.scrollTop : 0;

    // Totals
    const totalValue = rows.reduce((s, r) => s + r.value, 0);
    const totalCost = rows.reduce((s, r) => s + r.cost, 0);
    const totalGain = totalValue - totalCost;
    const totalPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;

    // "Market closed" once, in the header, instead of on every row
    const allClosed =
        rows.length > 0 &&
        rows.every(r => r.stock.priceStatus === 'closed');

    // Sorted holdings
    const sorted = [...rows];

    if (marketScreenSort === 'return') {
        sorted.sort((a, b) => b.returnPct - a.returnPct);
    } else if (marketScreenSort === 'az') {
        sorted.sort((a, b) =>
            String(a.stock.ticker).localeCompare(String(b.stock.ticker)));
    } else {
        sorted.sort((a, b) => b.value - a.value);
    }

    // Top movers: only worth showing with 3+ holdings.
    // Ranked by return since entry (portfolio data has no daily change yet).
    const movers = rows.length >= 3
        ? [...rows]
            .filter(r => r.hasPrice)
            .sort((a, b) => Math.abs(b.returnPct) - Math.abs(a.returnPct))
            .slice(0, 3)
        : [];

    const moversHtml = movers.length ? `
        <div class="ms-section-head">
            <h3>Top movers</h3>
            <small>Since entry</small>
        </div>
        <div class="ms-movers">
            ${movers.map(r => `
                <div class="ms-mover">
                    <p class="ms-mover-ticker">${escapeHtml(r.stock.ticker)}</p>
                    <p class="ms-mover-pct ${msClass(r.returnPct)}">
                        ${msSigned(r.returnPct)}
                    </p>
                </div>
            `).join('')}
        </div>
    ` : '';

    // Holdings
    const listHtml = sorted.length ? sorted.map((r, i) => {

        const s = r.stock;
        const t = escapeHtml(s.ticker);
        const open = marketScreenOpenRow === s.ticker;

        // Only flag prices that need attention; "closed" lives in the header
        const showFresh =
            s.priceStatus && !['closed', 'fresh'].includes(s.priceStatus);

        return `
            <div class="ms-row ${open ? 'open' : ''}" data-ticker="${t}">

                <div class="ms-row-main stock-item" data-action="toggle">
                    ${stockAvatarHtml(s, i)}

                    <div class="ms-row-info stock-info">
                        <p class="ms-row-ticker stock-ticker">${t}</p>
                        <p class="ms-row-sub">
                            ${r.qty} shares @ ${sign}${formatNumber(r.buy)}
                        </p>
                    </div>

                    <div class="ms-row-right">
                        <p class="ms-row-value">
                            ${r.hasPrice ? sign + formatNumber(r.value) : '—'}
                        </p>
                        <p class="ms-row-return ${msClass(r.returnPct)}">
                            ${r.hasPrice ? msSigned(r.returnPct) : '—'}
                        </p>
                        ${showFresh ? priceFreshnessHtml(s) : ''}
                    </div>
                </div>

                <div class="ms-row-actions">
                    <button type="button" data-action="details">Details</button>
                    <button type="button" data-action="edit">Edit</button>
                    <button type="button" data-action="alert">Alert</button>
                    <button type="button" data-action="sell" class="ms-act-sell">Sell</button>
                </div>

            </div>
        `;
    }).join('') : `
        <div class="ms-empty">
            <p>No ${market === 'US' ? 'US' : 'NGX'} holdings yet</p>
        </div>
    `;

    // Sold history for THIS market only, shown right on this screen
    let soldHtml = '';

    if (marketScreenShowSold) {

        const sold = (state.sold.stocks || [])
            .filter(s => s.market === market);

        const realised = sold.reduce(
            (sum, s) =>
                sum + ((Number(s.sellPrice) || 0) - (Number(s.buyPrice) || 0)) *
                      (Number(s.quantity) || 0),
            0
        );

        soldHtml = `
            <div class="ms-sold" id="msSold">
                <div class="ms-section-head">
                    <h3>Sold stocks</h3>
                </div>

                ${sold.length ? `
                    <p class="ms-sold-summary">
                        Total
                        <span class="${msClass(realised)}">
                            ${realised >= 0 ? '+' : '-'}${sign}${formatNumber(Math.abs(realised))}
                        </span>
                    </p>

                    ${sold.map((s, i) => {
                        const qty = Number(s.quantity) || 0;
                        const buy = Number(s.buyPrice) || 0;
                        const sell = Number(s.sellPrice) || 0;
                        const gain = (sell - buy) * qty;
                        const pct = buy > 0 ? ((sell - buy) / buy) * 100 : 0;

                        return `
                            <div class="ms-sold-item stock-item">
                                ${stockAvatarHtml(s, i)}
                                <div class="ms-row-info stock-info">
                                    <p class="ms-row-ticker stock-ticker">${escapeHtml(s.ticker)}</p>
                                    <p class="ms-row-sub">
                                        ${qty} shares · ${sign}${formatNumber(buy)}
                                        to ${sign}${formatNumber(sell)}
                                    </p>
                                </div>
                                <div class="ms-sold-right">
                                    <p class="ms-row-value ${msClass(gain)}">
                                        ${gain >= 0 ? '+' : '-'}${sign}${formatNumber(Math.abs(gain))}
                                    </p>
                                    <p class="ms-row-return ${msClass(gain)}">
                                        ${msSigned(pct)}
                                    </p>
                                </div>
                            </div>
                        `;
                    }).join('')}
                ` : `
                    <p class="ms-news-empty">
                        No ${market === 'US' ? 'US' : 'NGX'} stocks sold yet.
                    </p>
                `}
            </div>
        `;
    }

    const newsHtml = msNewsSectionHtml(market);

    screen.innerHTML = `
        <div class="ms-top">
            <button type="button" class="ms-back" data-action="back"
                aria-label="Back">
                <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
            </button>
            <div>
                <p class="ms-title">${name}</p>
                ${allClosed ? '<p class="ms-status">Market closed</p>' : ''}
            </div>
        </div>

        <div class="ms-body">

            <div class="ms-amount">
                <p class="ms-amount-value">${sign}${formatNumber(totalValue)}</p>
                <p class="ms-amount-return ${msClass(totalGain)}">
                    ${totalGain >= 0 ? '+' : '-'}${sign}${formatNumber(Math.abs(totalGain))}
                    (${msSigned(totalPct)})
                </p>
                <p class="ms-amount-sub">
                    Invested ${sign}${formatNumber(totalCost)}
                </p>
            </div>

            ${moversHtml}

            <div class="ms-section-head">
                <h3>Holdings</h3>
                <select class="ms-sort" aria-label="Sort holdings">
                    <option value="value" ${marketScreenSort === 'value' ? 'selected' : ''}>Value</option>
                    <option value="return" ${marketScreenSort === 'return' ? 'selected' : ''}>Return</option>
                    <option value="az" ${marketScreenSort === 'az' ? 'selected' : ''}>A to Z</option>
                </select>
            </div>

            <div class="ms-list">${listHtml}</div>

            <div class="ms-buttons">
                <button type="button" class="ms-btn-add" data-action="add">
                    Add holding
                </button>
                <button type="button" class="ms-btn-sold" data-action="sold">
                    ${marketScreenShowSold ? 'Hide sold history' : 'Sold history'}
                </button>
            </div>

            ${soldHtml}

            ${newsHtml}

        </div>
    `;

    const body = screen.querySelector('.ms-body');
    if (body) body.scrollTop = scrollTop;
}


/* ---------- Clicks ---------- */

function onMarketScreenClick(e) {

    const el = e.target.closest('[data-action]');
    if (!el) return;

    const action = el.dataset.action;
    const market = marketScreenMarket;
    const row = el.closest('.ms-row');
    const ticker = row ? row.dataset.ticker : null;

    switch (action) {

        case 'back':
            closeMarketScreen();
            break;

        case 'toggle':
            marketScreenOpenRow =
                marketScreenOpenRow === ticker ? null : ticker;
            row.classList.toggle('open', marketScreenOpenRow === ticker);
            // close any other open row
            document.querySelectorAll('#marketScreen .ms-row.open')
                .forEach(r => {
                    if (r !== row) r.classList.remove('open');
                });
            break;

        case 'details':
            showStockDetailModal(ticker, market);
            break;

        case 'edit':
            openEditStockModal(ticker, market);
            break;

        case 'alert':
            openAlertForStock(ticker, market);
            break;

        case 'sell':
            confirmSellFromDetail(ticker, market);
            break;

        case 'add': {
            closeMarketScreen();
            const sel = document.getElementById('addMarket');
            if (sel) sel.value = market;
            openAddStockModal();
            break;
        }

        case 'sold':
            marketScreenShowSold = !marketScreenShowSold;
            renderMarketScreen();

            if (marketScreenShowSold) {
                const target = document.getElementById('msSold');
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            break;

        case 'news':
            closeMarketScreen();
            switchTab(msNewsTabName());
            break;
    }
}


/* ---------- Keep the screen fresh after edits, sells and refreshes ---------- */

(function hookUpdateUI() {

    const original = window.updateUI;
    if (typeof original !== 'function') return;

    window.updateUI = function (options) {
        original(options);

        const screen = document.getElementById('marketScreen');
        if (screen && screen.classList.contains('active')) {
            renderMarketScreen();
        }
    };
})();


// Old name still used by app.js; the list now lives in the full screen
function renderMarketStockList() {
    renderMarketScreen();
}
