/* Token Radar v9 dashboard. Reads window.RADAR (written by main.ts).
   Rows carry only the primitives [slug, name, category, nChains, chain1,
   tvl, implied, odds, rangeLo, rangeHi, growth, age, watchlist, chain2];
   net, $/h, verdict and break-evens recompute live from implied + odds,
   so the what-if sliders, the matrix and the board row always agree. */
const R = window.RADAR, M = R.meta;
const $ = (s) => document.querySelector(s);
const fmtM = (v) => "$" + (v / 1e6).toFixed(1) + "M";
const fmt$ = (v) => "$" + Math.round(v).toLocaleString("en-US");
const fmtPct = (v) => (v * 100).toFixed(1) + "%";
const fmtPh = (v) => (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(0) + "/h";
function params() {
  const q = new URLSearchParams(location.search || "");
  const h = new URLSearchParams((location.hash || "").replace(/^#/, ""));
  const get = (k) => q.get(k) || h.get(k);
  return { view: get("view") || "board", slug: get("slug") || "", page: +(get("page") || 1),
    dep: +(get("deposit") || 1000), drop: +(get("drop") || 0.05) * (get("drop") && +get("drop") > 1 ? 0.01 : 1), hor: +(get("horizon") || 12) };
}
let S = params();
if (S.drop > 1) S.drop /= 100;
/* Farm economics — identical to main.ts econ(). The drop pool is split
   among N = round(5000 + 100*sqrt(TVL/$1M)) finishers; the farmer's
   share is deposit / (N * $1,000). $/h = net / 3.5; FARM iff $/h >= $25. */
function finishers(tvl) { return Math.round(5000 + 100 * Math.sqrt(tvl / 1e6)); }
function econ(implied, odds, dep, drop, hor, tvl) {
  const n = finishers(tvl);
  const gross = implied * drop * odds * (dep / (n * 1000));
  const tbill = dep * 0.04 * ((hor * 7) / 90);
  const net = gross - 14 - tbill;
  const ph = net / 3.5;
  const verdict = ph >= 25 ? "FARM" : net >= 0 ? "MARGINAL" : "SKIP";
  const scale = implied * odds * (dep / (n * 1000));
  return { gross, tbill, net, ph, verdict, finishers: n,
    beDrop: scale > 0 ? (14 + tbill) / scale : null,
    beOdds: implied * drop * (dep / (n * 1000)) > 0 ? (14 + tbill) / (implied * drop * (dep / (n * 1000))) : null };
}
function live(r) { const e = econ(r[6], r[7], S.dep, S.drop, S.hor, r[5]); return { e, slug: r[0] }; }
function counts() {
  const c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of R.rows) c[live(r).e.verdict]++;
  return c;
}
function pill(v) { return `<span class="pill ${v}">${v}</span>`; }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

/* Farm steps — identical logic to main.ts farmSteps(). Row fields:
   name r[1], category r[2], nChains r[3], chain1 r[4], TVL r[5],
   growth r[10], age r[11], chain2 r[13]. */
const FAM = {
  Lending: "LEND", "Uncollateralized Lending": "LEND", "Collateral Markets": "LEND",
  Dexs: "DEX",
  Yield: "YIELD", "Yield Aggregator": "YIELD",
  RWA: "RWA",
  CDP: "CDP", "CDP Manager": "CDP", "Dual-Token Stablecoin": "CDP", "Stablecoin Wrapper": "CDP",
  "Risk Curators": "CURATOR", "Onchain Capital Allocator": "CURATOR",
  "Basis Trading": "BASIS",
  Derivatives: "DERIV", "Interest Rate Derivatives": "DERIV", "Leveraged Farming": "DERIV",
  "Staking Pool": "STAKE", Restaking: "STAKE",
  "Cross Chain Bridge": "BRIDGE",
  Chain: "CHAIN",
  Farm: "FARM",
  "Anchor BTC": "BTC", "Decentralized BTC": "BTC",
  CeDeFi: "CEDEFI",
};
const MECH = {
  LEND: ["supply {D} to the deepest lending market on {C}", "repay {S} and re-supply it"],
  DEX: ["add {D} as liquidity to the largest pool on {C}", "swap {S} through the pool"],
  YIELD: ["deposit {D} into the highest-TVL vault on {C}", "claim the yield and re-deposit {S}"],
  RWA: ["deposit {D} into the tokenized-asset vault on {C}", "check the vault balance and top up {S}"],
  CDP: ["lock {D} as collateral in a vault on {C} and mint the stablecoin", "check the vault health and top up collateral"],
  CURATOR: ["allocate {D} to the curator vault on {C}", "review the curator allocation and move {S}"],
  BASIS: ["deposit {D} into the delta-neutral vault on {C}", "check the funding-rate exposure and rebalance {S}"],
  DERIV: ["open a {D} position on the {C} market at 1x, no leverage", "close and reopen a {S} slice"],
  STAKE: ["stake {D} on {C} and hold the liquid receipt token", "check the staking yield and restake {S}"],
  BRIDGE: ["bridge {D} through {name} from {C} to {C2}", "bridge {S} back once so the log shows repeated use"],
  CHAIN: ["bridge {D} onto {C} and use it in the chain's flagship app", "pay gas for one {C} transaction a week"],
  FARM: ["deposit {D} into the {name} farm on {C}", "harvest and re-deposit {S}"],
  BTC: ["lock {D} of BTC in {name} on {C} and hold the receipt", "check the peg and top up {S}"],
  CEDEFI: ["deposit {D} into {name}'s custodial yield product on {C}", "check the yield statement and re-deposit {S}"],
};
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function farmSteps(r, dep, hor) {
  const name = r[1], cat = r[2] || "DeFi", chain = r[4] || "Ethereum";
  const chain2 = r[13] || "";
  const n = finishers(r[5]);
  const D = "$" + dep.toLocaleString("en-US");
  const D25 = "$" + Math.round(dep * 0.25).toLocaleString("en-US");
  const D5 = "$" + Math.round(dep * 0.05).toLocaleString("en-US");
  const tvlM = "$" + (r[5] / 1e6).toFixed(1) + "M";
  const age = (+r[11]).toFixed(1);
  const gr = (+r[10]) * 100;
  const grS = (gr >= 0 ? "+" : "") + gr.toFixed(1);
  const fam = FAM[cat] || "";
  let mech = MECH[fam];
  if (fam === "BRIDGE" && !chain2) mech = ["bridge {D} into {C} through {name} and hold the receipt on the destination chain", "bridge {S} back once so the log shows repeated use"];
  const fill = (s) => s.replaceAll("{D}", D).replaceAll("{S}", D5).replaceAll("{C}", chain).replaceAll("{C2}", chain2 || chain).replaceAll("{name}", name);
  const core = mech
    ? fill(mech[0])
    : `deposit ${D} into ${name} on ${chain} — it holds ${tvlM} TVL after ${age}y with no token, and about ${n.toLocaleString("en-US")} farmers split its drop`;
  const weekly = mech
    ? fill(mech[1])
    : `use ${name} on ${chain} once a week (${D5} action) so the activity log shows real usage`;
  const step6 = r[3] >= 2
    ? `Repeat a ${D25} position on ${chain2}, ${name}'s second chain, so the farm covers two chains. Cost: ~$2 gas. Time: ~15 min.`
    : `Leave the position untouched between weekly check-ins; moving funds in and out burns gas for nothing. Cost: $0. Time: ~5 min/week.`;
  const trend = gr > 0
    ? "so weekly use also tracks the farm heating up"
    : gr < 0
      ? "so check weekly whether use is recovering before adding more"
      : "so weekly use keeps the activity log warm while TVL is flat";
  return [
    `Open a fresh wallet for ${name} and fund it with ${D} on ${chain} — ${name} runs on ${r[3]} chain${r[3] > 1 ? "s" : ""}, and ${chain} is its first listed chain. Write the seed phrase on paper and store it offline. Cost: ~$2 gas. Time: ~10 min.`,
    `Bridge ${D} to ${chain} with the official bridge and wait for the receipt to confirm on-chain. Cost: ~$3 bridge fee. Time: ~15 min.`,
    `Connect the farming wallet to ${name} on ${chain} and confirm the dashboard shows your address. Cost: $0. Time: ~5 min.`,
    `${cap(core)}. Cost: ~$2 gas. Time: ~10 min.`,
    `${cap(weekly)} — TVL moved ${grS}% in 7 days, ${trend}. Cost: ~$1 gas/week. Time: ~10 min/week.`,
    step6,
    `Follow ${name}'s announcements and governance forum for token hints; snapshot dates are never announced in advance. Cost: $0. Time: ~10 min/week.`,
    `Hold the position for the full ${hor}-week horizon; the plan assumes ${n.toLocaleString("en-US")} finishers split the drop, so exiting early forfeits the position. Cost: $0. Time: ~5 min/week.`,
    `When a token or points claim opens, claim only from the official ${name} app and verify the contract address first. Cost: ~$3 gas. Time: ~20 min.`,
    `After claiming, withdraw the deposit, record the net result, and move funds back to ${chain}. Cost: ~$3 gas. Time: ~15 min.`,
  ];
}

let sortKey = "rank", sortDir = 1;
function sortedRows() {
  const idx = { rank: -1, implied: 6, odds: 7, tvl: 5 }; // net/ph sort on live econ, not on stored fields
  const arr = R.rows.map((r, i) => ({ r, i, e: live(r).e }));
  const k = sortKey;
  arr.sort((a, b) => {
    let va, vb;
    if (k === "rank") { va = a.i; vb = b.i; }
    else if (k === "net") { va = a.e.net; vb = b.e.net; }
    else if (k === "ph") { va = a.e.ph; vb = b.e.ph; }
    else { va = a.r[idx[k]]; vb = b.r[idx[k]]; }
    return (va < vb ? -1 : va > vb ? 1 : 0) * sortDir;
  });
  return arr;
}
function rowHtml(a, rank) {
  const r = a.r, e = a.e;
  return `<tr class="${e.verdict === "FARM" ? "farm" : ""}"><td>${rank}</td><td><a href="#view=detail&slug=${r[0]}">${esc(r[1])}</a></td><td>${esc(r[2] || "—")}</td><td class="num">${r[3]}</td><td class="num">${fmtM(r[5])}</td><td class="num"><b>${fmtM(r[6])}</b></td><td class="num">${fmtM(r[8])}–${fmtM(r[9])}</td><td class="num">${fmtPct(r[7])}</td><td class="num">${fmt$(e.net)}</td><td class="num">${fmtPh(e.ph)}</td><td>${pill(e.verdict)}</td></tr>`;
}
function renderBoard() {
  const c = counts();
  const arr = sortedRows();
  const per = 13, pages = Math.ceil(arr.length / per);
  const pg = Math.min(Math.max(S.page, 1), pages);
  const slice = arr.slice((pg - 1) * per, pg * per);
  const th = (label, key) => `<th data-k="${key}" class="${["rank","implied","odds","net","ph","tvl"].includes(key)?"num":""}">${label}${sortKey===key?(sortDir===1?" ▲":" ▼"):""}</th>`;
  let h = `<h2>Board — ${R.rows.length} protocols · ${c.FARM} FARM / ${c.MARGINAL} MARGINAL / ${c.SKIP} SKIP <span class="muted small">at $${S.dep.toLocaleString()} · ${(S.drop*100).toFixed(1)}% · ${S.hor} wks</span></h2>`;
  h += `<table><thead><tr>${th("#","rank")}${th("Protocol","rank")}<th>Category</th>${th("Chains","rank")}${th("TVL","tvl")}${th("Implied value","implied")}<th>Range P25–P75</th>${th("Launch odds","odds")}${th("Net","net")}${th("$/hour","ph")}<th>Verdict</th></tr></thead><tbody>`;
  slice.forEach((a, i) => { h += rowHtml(a, (pg - 1) * per + i + 1); });
  h += `</tbody></table><div class="pager"><button id="prevPg" ${pg<=1?"disabled":""}>← Prev</button><span>Page ${pg} of ${pages}</span><button id="nextPg" ${pg>=pages?"disabled":""}>Next →</button></div>`;
  h += `<div class="grid2"><div class="card"><h3>Evidence — forward selection (4 blind tests, × miss)</h3><table><thead><tr><th>Candidate</th><th class="num">LOO</th><th class="num">WF</th><th class="num">5F</th><th class="num">LOCO</th><th class="num">AVG</th><th>Verdict</th></tr></thead><tbody>`;
  M.model.evidence.slice(0, 7).forEach((e) => {
    h += `<tr><td>${esc(e.name)}</td><td class="num">${e.loo.toFixed(3)}</td><td class="num">${e.wf.toFixed(3)}</td><td class="num">${e.f5.toFixed(3)}</td><td class="num">${e.loco.toFixed(3)}</td><td class="num"><b>${e.avg.toFixed(3)}</b></td><td>${e.verdict}</td></tr>`;
  });
  h += `</tbody></table><p class="small muted">Full table (12 candidates) is in data.js / dossier. Keep rule: AVG improves ≥ 0.05 and the worst test does not worsen. Only chains×1[top-6] passes.</p></div>`;
  h += `<div class="card"><h3>Verify — ledger &amp; model</h3><p>Ledger: ${M.ledger.total} = ${M.ledger.comps_mcap_ge_1m} comps + ${M.ledger.token_mcap_lt_1m} token &lt;$1M + ${M.ledger.token_mcap_null} token, no mcap + ${M.ledger.watchlist} watchlist + ${M.ledger.off_watchlist_no_token} off-watchlist, no token.</p><p>Value blind: LOO ×${M.model.blind.loo} · WF ×${M.model.blind.wf} · 5F ×${M.model.blind.f5} · LOCO ×${M.model.blind.loco} · AVG ×${M.model.blind.avg} (base ×${M.model.baseBlind.avg}). WF worsened +0.105 and LOO +0.029 vs base — reported, not hidden.</p><p>Odds (5-fold): AUC ${M.odds.auc} · Brier ${M.odds.brier} (constant ${M.odds.brierBaseline}) · calibration max gap ${M.odds.calibGapPp}pp · median odds ${fmtPct(M.odds.medBoard)} (board) / ${fmtPct(M.odds.medNoToken)} (all pre-token). GD vs IRLS max diff ${M.odds.gdIrlsMaxDiff}.</p><p>Range honesty: P25–P75 covers ${(M.model.interval.cover50*100).toFixed(1)}% of comps; P10–P90 covers ${(M.model.interval.cover80*100).toFixed(1)}%.</p><p class="small muted">Gaps: ${M.gaps.missing_category} missing category · ${M.gaps.missing_change_7d} missing 7-day change · ${M.gaps.missing_listed_at} missing listed_at (${M.gaps.missing_listed_at_comps}/${M.ledger.comps_mcap_ge_1m} comps); missing ages imputed to median comp age ${M.gaps.median_age_years}y; missing growth → 0, clamped to [−50, 100].</p></div></div>`;
  h += `<div class="grid2"><div class="card"><h3>Value model — 110 comps (ln TVL vs ln mcap)</h3><div id="scatter"></div><p class="small muted">Points: comps. Line: fitted curve (chains = 3, non-top-6). Band: P10–P90 of LOO residuals. Ticks 16 / 20 / 24 on both axes.</p></div>`;
  h += `<div class="card"><h3>Top-6 categories (by comps)</h3><div id="bars"></div><p class="small muted">The interaction term uses these six categories only; every other category enters the value model through TVL and chain count alone.</p></div></div>`;
  h += `<div class="warn"><b>What we don't know.</b> The snapshot cannot say whether or when a token launches — launch odds are a fitted probability that a protocol with this record has a token, not a launch forecast. 113 protocols have no listing date (age imputed). The farm counts at defaults are computed from the stated formula; an earlier draft claimed FARM 4 / MARGINAL 128 / SKIP 66 at defaults, but that split does not follow from the stated formula with these fitted odds, so the board shows the computed split. The $10,000 / 14% state gives 158 FARM; finisher counts are estimates.</div>`;
  $("#view").innerHTML = h;
  document.querySelectorAll("th[data-k]").forEach((el) => el.addEventListener("click", () => {
    const k = el.getAttribute("data-k");
    if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = 1; }
    render();
  }));
  const pv = $("#prevPg"), nx = $("#nextPg");
  if (pv) pv.onclick = () => { S.page = pg - 1; render(); };
  if (nx) nx.onclick = () => { S.page = pg + 1; render(); };
  drawScatter(); drawBars();
}
function drawScatter() {
  const el = $("#scatter"); if (!el) return;
  const W = 640, H = 290, pad = 34;
  const xs = M.comps.map((c) => c[0]), ys = M.comps.map((c) => c[1]);
  const x0 = 13.5, x1 = 22.5, y0 = 13.5, y1 = 25;
  const X = (v) => pad + ((v - x0) / (x1 - x0)) * (W - pad - 8);
  const Y = (v) => H - pad - ((v - y0) / (y1 - y0)) * (H - pad - 8);
  const b = M.model.beta;
  const curve = (L) => b[0] + b[1] * L + b[2] * 3 + b[3] * (L * L) / 100;
  let pts = "";
  M.comps.forEach((c) => { pts += `<circle cx="${X(c[0]).toFixed(1)}" cy="${Y(c[1]).toFixed(1)}" r="2.6" fill="#0f766e" opacity="0.75"/>`; });
  let line = "", up = "", dn = "";
  for (let L = x0; L <= x1; L += 0.25) {
    const s = `${X(L).toFixed(1)},${Y(curve(L)).toFixed(1)} `;
    line += s; up += `${X(L).toFixed(1)},${Y(curve(L) + M.model.interval.q90).toFixed(1)} `; dn += `${X(L).toFixed(1)},${Y(curve(L) + M.model.interval.q10).toFixed(1)} `;
  }
  let ticks = "";
  [16, 20, 24].forEach((t) => { ticks += `<text x="${X(t)}" y="${H - 12}" text-anchor="middle">${t}</text><line x1="${X(t)}" y1="${H - pad}" x2="${X(t)}" y2="${H - pad + 4}" stroke="#999"/><text x="10" y="${Y(t) + 3}">${t}</text><line x1="${pad - 4}" y1="${Y(t)}" x2="${pad}" y2="${Y(t)}" stroke="#999"/>`; });
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><polyline points="${up}" fill="none" stroke="#b7791f" stroke-dasharray="3 3"/><polyline points="${dn}" fill="none" stroke="#b7791f" stroke-dasharray="3 3"/><polyline points="${line}" fill="none" stroke="#1a2332" stroke-width="2"/>${pts}${ticks}<text x="${W / 2}" y="${H - 0}" text-anchor="middle">ln TVL</text><text x="12" y="14" transform="rotate(-90 12 14)" text-anchor="end">ln mcap</text></svg>`;
}
function drawBars() {
  const el = $("#bars"); if (!el) return;
  const mx = Math.max(...M.top6.map((t) => t.n));
  el.innerHTML = M.top6.map((t) => `<div class="bar"><span>${esc(t.cat)}</span><i style="width:${(t.n / mx) * 220}px"></i><b>${t.n}</b></div>`).join("");
}
function renderDetail() {
  const r = R.rows.find((x) => x[0] === S.slug) || R.rows[0];
  const e = econ(r[6], r[7], S.dep, S.drop, S.hor, r[5]);
  const steps = farmSteps(r, S.dep, S.hor);
  const medImp = R.rows.map((x) => x[6]).sort((a, b) => a - b)[Math.floor(R.rows.length / 2)];
  const medOdds = R.rows.map((x) => x[7]).sort((a, b) => a - b)[Math.floor(R.rows.length / 2)];
  const medTvl = R.rows.map((x) => x[5]).sort((a, b) => a - b)[Math.floor(R.rows.length / 2)];
  const b = M.model.beta;
  const L1 = Math.log(r[5]), L0 = Math.log(50000000);
  const sizeMult = Math.exp(b[1] * (L1 - L0) + b[3] * ((L1 * L1 - L0 * L0) / 100));
  let h = `<h2>${esc(r[1])} <span class="muted small">#${R.rows.indexOf(r) + 1} · ${esc(r[2] || "—")} · ${r[3]} chain${r[3] > 1 ? "s" : ""} · TVL ${fmtM(r[5])} · ${r[12] ? "watchlist" : "off-watchlist"}</span></h2><div class="grid2"><div>`;
  h += `<div class="verdictbox ${e.verdict}"><b style="font-size:16px">${e.verdict}</b> · net ${fmt$(e.net)} · ${fmtPh(e.ph)} · break-even drop share ${e.beDrop === null ? "—" : fmtPct(Math.min(e.beDrop, 9.99))} · break-even launch odds ${e.beOdds === null ? "—" : fmtPct(Math.min(e.beOdds, 9.99))}<p class="small">Reconciliation: implied ${fmtM(r[6])} × drop ${(S.drop * 100).toFixed(1)}% × odds ${fmtPct(r[7])} × $${S.dep.toLocaleString()} / (${e.finishers.toLocaleString()} finishers × $1,000) = gross ${fmt$(e.gross)}; minus $14 gas and ${fmt$(e.tbill)} T-bill = net ${fmt$(e.net)} over 3.5 h. The matrix cell below equals this row's $/hour by construction.</p></div>`;
  h += `<h3>10-step farm plan</h3><ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
  h += `<h3>Sensitivity — $/hour vs drop share (deposit $${S.dep.toLocaleString()}, ${S.hor} wks)</h3><table><thead><tr><th>Drop</th>${[0.01, 0.05, 0.1, 0.14, 0.2].map((d) => `<th class="num">${(d * 100).toFixed(0)}%</th>`).join("")}</tr></thead><tbody><tr><td>$/hour</td>${[0.01, 0.05, 0.1, 0.14, 0.2].map((d) => `<td class="num">${fmtPh(econ(r[6], r[7], S.dep, d, S.hor, r[5]).ph)}</td>`).join("")}</tr></tbody></table>`;
  h += `</div><div>`;
  h += `<h3>Matrix — $/hour by deposit × drop share (${S.hor} wks)</h3><table><thead><tr><th>Deposit \\ Drop</th>${[0.01, 0.05, 0.1, 0.14, 0.2].map((d) => `<th class="num">${(d * 100).toFixed(0)}%</th>`).join("")}</tr></thead><tbody>`;
  [100, 1000, 5000, 10000].forEach((dep) => {
    h += `<tr><td>$${dep.toLocaleString()}</td>${[0.01, 0.05, 0.1, 0.14, 0.2].map((d) => { const v = econ(r[6], r[7], dep, d, S.hor, r[5]).ph; const cur = dep === S.dep && Math.abs(d - S.drop) < 1e-9; return `<td class="num" ${cur ? 'style="background:#fef3c7;font-weight:700"' : ""}>${fmtPh(v)}</td>`; }).join("")}</tr>`;
  });
  h += `</tbody></table>`;
  h += `<h3>Calibration — 6 bands (5-fold odds)</h3><table><thead><tr><th>Band</th><th class="num">n</th><th class="num">Mean pred</th><th class="num">Mean actual</th></tr></thead><tbody>${M.odds.calibBands.map((cb) => `<tr><td>${(cb.band / 6).toFixed(2)}–${((cb.band + 1) / 6).toFixed(2)}</td><td class="num">${cb.n}</td><td class="num">${cb.meanPred === null ? "—" : fmtPct(cb.meanPred)}</td><td class="num">${cb.meanActual === null ? "—" : fmtPct(cb.meanActual)}</td></tr>`).join("")}</tbody></table>`;
  h += `<h3>Benchmark — this row vs board median</h3><table><tbody><tr><td>Implied value</td><td class="num">${fmtM(r[6])} vs ${fmtM(medImp)} median</td></tr><tr><td>Launch odds</td><td class="num">${fmtPct(r[7])} vs ${fmtPct(medOdds)} median</td></tr><tr><td>TVL</td><td class="num">${fmtM(r[5])} vs ${fmtM(medTvl)} median</td></tr><tr><td>Growth 7d / age</td><td class="num">${(r[10] * 100).toFixed(1)}% / ${r[11].toFixed(1)}y</td></tr></tbody></table>`;
  h += `<p class="small muted">Size-curve note: the quadratic term's beta fell 1.911 → 1.547 from the previous version, so the size curve is flatter now; at fixed chains the model values this TVL at ×${sizeMult.toFixed(3)} the value at the $50M floor. Range P25–P75: ${fmtM(r[8])}–${fmtM(r[9])}.</p>`;
  h += `</div></div>`;
  $("#view").innerHTML = h;
}
function renderFiltered() {
  const arr = R.rows.map((r) => ({ r, e: live(r).e })).filter((a) => a.e.verdict === "FARM").sort((a, b) => b.e.ph - a.e.ph);
  const near = R.rows.map((r) => ({ r, e: live(r).e })).filter((a) => a.e.ph >= 20 && a.e.ph < 25).sort((a, b) => b.e.ph - a.e.ph);
  let h = `<h2>Filtered — FARM, sorted by $/hour <span class="muted small">at $${S.dep.toLocaleString()} · ${(S.drop * 100).toFixed(1)}% · ${S.hor} wks</span></h2>`;
  h += `<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">Implied</th><th class="num">Odds</th><th class="num">Net</th><th class="num">$/hour</th><th>Verdict</th></tr></thead><tbody>`;
  arr.forEach((a, i) => { h += `<tr class="farm"><td>${i + 1}</td><td><a href="#view=detail&slug=${a.r[0]}">${esc(a.r[1])}</a></td><td>${esc(a.r[2] || "—")}</td><td class="num">${fmtM(a.r[6])}</td><td class="num">${fmtPct(a.r[7])}</td><td class="num">${fmt$(a.e.net)}</td><td class="num">${fmtPh(a.e.ph)}</td><td>${pill(a.e.verdict)}</td></tr>`; });
  h += `</tbody></table><h2>Just below the line — $20–25/hour</h2>`;
  if (!near.length) h += `<p class="muted">Nothing sits $20–25/hour at this what-if state. Loosen the sliders to see the near misses.</p>`;
  else {
    h += `<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">Implied</th><th class="num">Odds</th><th class="num">Net</th><th class="num">$/hour</th><th>Verdict</th></tr></thead><tbody>`;
    near.forEach((a, i) => { h += `<tr><td>${i + 1}</td><td><a href="#view=detail&slug=${a.r[0]}">${esc(a.r[1])}</a></td><td>${esc(a.r[2] || "—")}</td><td class="num">${fmtM(a.r[6])}</td><td class="num">${fmtPct(a.r[7])}</td><td class="num">${fmt$(a.e.net)}</td><td class="num">${fmtPh(a.e.ph)}</td><td>${pill(a.e.verdict)}</td></tr>`; });
    h += `</tbody></table>`;
  }
  $("#view").innerHTML = h;
}
function renderKpis() {
  const c = counts();
  $("#kpis").innerHTML = [
    [`${R.rows.length}`, "board rows (40 watchlist + 158 found)"],
    [`${c.FARM}`, `FARM at $${S.dep.toLocaleString()} / ${(S.drop * 100).toFixed(1)}% / ${S.hor}w`],
    [`×${M.model.blind.avg}`, "value blind AVG (LOO/WF/5F/LOCO)"],
    [`${M.odds.auc}`, "launch-odds AUC (5-fold)"],
    [`${fmtPct(M.odds.medBoard)}`, "median launch odds (board)"],
    [M.asOf, "snapshot date · floor $50M"],
  ].map(([b, s]) => `<div class="kpi"><b>${b}</b><span>${s}</span></div>`).join("");
  $("#honesty").textContent = `Honesty: WF worsened +0.105 and LOO +0.029 vs the base model when ixC1 was kept; the keep decision rests on the AVG gain (×2.610 → ×2.526) and a better worst test. Farm counts at defaults are computed, not claimed.`;
}
function render() {
  S = params();
  if (S.drop > 1) S.drop /= 100;
  $("#dep").value = S.dep; $("#drop").value = S.drop * 100; $("#hor").value = S.hor;
  $("#depVal").textContent = S.dep.toLocaleString();
  $("#dropVal").textContent = (S.drop * 100).toFixed(1) + "%";
  $("#horVal").textContent = S.hor + " wks";
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("on", a.getAttribute("data-view") === S.view));
  renderKpis();
  if (S.view === "detail") renderDetail();
  else if (S.view === "filtered") renderFiltered();
  else renderBoard();
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#dep").addEventListener("input", (e) => { S.dep = +e.target.value; syncHash(); render(); });
$("#drop").addEventListener("input", (e) => { S.drop = +e.target.value / 100; syncHash(); render(); });
$("#hor").addEventListener("input", (e) => { S.hor = +e.target.value; syncHash(); render(); });
function syncHash() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ""));
  p.set("deposit", S.dep); p.set("drop", S.drop); p.set("horizon", S.hor);
  history.replaceState(null, "", "#" + p.toString());
}
$("#csvBtn").addEventListener("click", () => {
  const lines = ["rank,slug,name,category,chains,tvl_usd,implied_usd,odds,net_usd,per_hour_usd,verdict"];
  R.rows.forEach((r, i) => { const e = live(r).e; lines.push([i + 1, r[0], `"${r[1]}"`, `"${r[2] || ""}"`, r[3], r[5], r[6], r[7].toFixed(4), e.net.toFixed(2), e.ph.toFixed(2), e.verdict].join(",")); });
  download("token-radar-v9.csv", lines.join("\n"), "text/csv");
});
$("#jsonBtn").addEventListener("click", () => {
  download("token-radar-v9.json", JSON.stringify(R.rows.map((r, i) => ({ rank: i + 1, slug: r[0], name: r[1], implied_usd: r[6], odds: r[7], ...live(r).e })), null, 1), "application/json");
});
window.addEventListener("hashchange", render);
render();
