const { send, fetchText } = require('./_common');
const STOCKS = require('./stock_db');

const G = {
  top: [['^KS11','코스피','지수'],['^KQ11','코스닥','지수'],['005930.KS','삼성전자','국장'],['000660.KS','SK하이닉스','국장'],['^IXIC','나스닥','지수'],['BTC-USD','비트코인','코인']],
  kr: [['005930.KS','삼성전자','국장'],['000660.KS','SK하이닉스','국장'],['373220.KS','LG에너지솔루션','국장'],['005380.KS','현대차','국장'],['035420.KS','NAVER','국장'],['035720.KS','카카오','국장'],['068270.KS','셀트리온','국장'],['012450.KS','한화에어로스페이스','국장'],['042700.KS','한미반도체','국장'],['000270.KS','기아','국장'],['^KS11','코스피','지수'],['^KQ11','코스닥','지수']],
  us: [['NVDA','엔비디아','미장'],['TSLA','테슬라','미장'],['AAPL','애플','미장'],['MSFT','마이크로소프트','미장'],['GOOGL','알파벳','미장'],['AMZN','아마존','미장'],['META','메타','미장'],['^IXIC','나스닥','지수'],['^GSPC','S&P500','지수']],
  coin: [['BTC-USD','비트코인','코인'],['ETH-USD','이더리움','코인'],['XRP-USD','리플','코인'],['SOL-USD','솔라나','코인'],['BNB-USD','BNB','코인'],['DOGE-USD','도지코인','코인']],
  etf: [['069500.KS','KODEX 200','국내ETF'],['102110.KS','TIGER 200','국내ETF'],['091160.KS','KODEX 반도체','국내ETF'],['305720.KS','KODEX 2차전지산업','국내ETF'],['133690.KS','TIGER 미국나스닥100','국내ETF'],['360750.KS','TIGER 미국S&P500','국내ETF'],['SPY','SPY','미국ETF'],['QQQ','QQQ','미국ETF'],['SOXX','반도체 ETF','미국ETF'],['TQQQ','나스닥 3배','미국ETF']]
};

async function core(params) {
  const type = params?.type || 'top';
    if (type === 'krsearch') {
      const q = (params?.q || '').trim();
      if (!q) return { ok: true, type, count: 0, items: [] };
      const items = await krSearch(q);
      return { ok: true, type, count: items.length, items, updatedAt: new Date().toISOString() };
    }
    const group = G[type] || G.top;
    const items = [];
    for (const a of group) items.push(await safeQuote(...a));
    return { ok: true, type, count: items.length, items, updatedAt: new Date().toISOString() };
}

module.exports = async function handler(req, res) {
  try {
    const data = await core(req.query || {});
    send(res, data);
  } catch (e) {
    send(res, { ok: false, error: e.message || String(e), items: [] }, 502);
  }
};

function normalize(s){return String(s||'').toLowerCase().replace(/\s+/g,'').replace(/[()\[\]·.-]/g,'')}
function candidatesFromLocal(q){
  const nq=normalize(q);
  if(/^\d{6}$/.test(q)) return STOCKS.filter(s=>s.code===q).concat(STOCKS.some(s=>s.code===q)?[]:[{code:q,name:q,market:'KS'}]);
  return STOCKS.filter(s=>normalize(s.name).includes(nq)||normalize(s.code).includes(nq)).slice(0,20);
}

async function krSearch(q) {
  let rows = candidatesFromLocal(q);
  if (!rows.length) rows = await naverAutoComplete(q);
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (!/^\d{6}$/.test(r.code) || seen.has(r.code)) continue;
    seen.add(r.code);
    out.push(await safeKoreaQuote(r.code, r.name, r.market));
  }
  return out;
}

async function naverAutoComplete(q) {
  const urls = [
    'https://ac.finance.naver.com/ac?q=' + encodeURIComponent(q) + '&q_enc=UTF-8&st=111&r_format=json&r_enc=UTF-8',
    'https://ac.stock.naver.com/ac?q=' + encodeURIComponent(q) + '&target=stock&st=111&r_format=json&r_enc=UTF-8'
  ];
  for (const url of urls) {
    try {
      const text = (await fetchText(url, { accept: 'application/json,text/plain,*/*' })).trim();
      if (!text) continue;
      const cleaned = text.replace(/^callback\(/,'').replace(/^\(/,'').replace(/\);?$/,'').replace(/\)$/,'');
      const data = JSON.parse(cleaned);
      const arr = Array.isArray(data?.items?.[0]) ? data.items[0] : Array.isArray(data?.items) ? data.items : [];
      const rows = arr.map(v => {
        const code = String(v[0] || v.code || v.itemCode || '').replace(/[^0-9]/g, '').slice(0,6);
        const name = String(v[1] || v.name || v.itemName || code).replace(/<[^>]*>/g,'');
        return { code, name };
      }).filter(x=>/^\d{6}$/.test(x.code)).slice(0,20);
      if (rows.length) return rows;
    } catch(e) {}
  }
  return [];
}

async function safeKoreaQuote(code, name, market) {
  try { return await naverQuote(code, name); }
  catch (e1) {
    try { return await quote(code + '.' + (market || 'KS'), name || code, '국장'); }
    catch (e2) {
      try { return await quote(code + '.KQ', name || code, '국장'); }
      catch (e3) {
        return { symbol: code, name: name || code, tag: '국장', price: '조회실패', change: '잠시후 재시도', rawChange: 0, time: new Date().toISOString(), chart: naverChart(code) };
      }
    }
  }
}

async function naverQuote(code, name) {
  const url = 'https://api.finance.naver.com/service/itemSummary.nhn?itemcode=' + encodeURIComponent(code);
  const text = (await fetchText(url, { accept: 'application/json,text/plain,*/*', referer: 'https://finance.naver.com/' })).trim();
  if (!text || text[0] !== '{') throw new Error('네이버 시세 응답 없음');
  const d = JSON.parse(text);
  const now = Number(String(d.now || d.closePrice || '').replace(/,/g,''));
  const rate = Number(d.rate || 0);
  if (!now) throw new Error('네이버 현재가 없음');
  return { symbol: code, name: name || code, tag: '국장', price: '₩' + now.toLocaleString('ko-KR'), change: (rate >= 0 ? '+' : '') + rate.toFixed(2) + '%', rawChange: rate, time: new Date().toISOString(), chart: naverChart(code) };
}

async function safeQuote(symbol, name, tag) {
  try { return await quote(symbol, name, tag); }
  catch (e) { return { symbol, name, tag, price: '조회실패', change: '연결확인', rawChange: 0, time: new Date().toISOString(), chart: chart(symbol) }; }
}

async function quote(symbol, name, tag) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1m&includePrePost=true`;
  const j = JSON.parse(await fetchText(url, { accept: 'application/json' }));
  const r = j.chart?.result?.[0];
  if (!r) throw new Error(j.chart?.error?.description || 'Yahoo 응답없음');
  const m = r.meta || {};
  const closes = (r.indicators?.quote?.[0]?.close || []).filter(v => typeof v === 'number');
  const p = Number(m.regularMarketPrice || closes.at(-1) || m.previousClose || 0);
  const prev = Number(m.chartPreviousClose || m.previousClose || closes[0] || p);
  const pct = prev ? ((p - prev) / prev * 100) : 0;
  return { symbol, name, tag, price: fmt(p, m.currency, symbol), change: (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%', rawChange: pct, time: new Date((m.regularMarketTime || Date.now()/1000)*1000).toISOString(), chart: chart(symbol) };
}

function fmt(n, c, s) {
  if (!n) return '대기';
  const indexSymbols = ['^KS11','^KQ11','^IXIC','^GSPC','^DJI','^RUT'];
  const isIndex = indexSymbols.includes(s);
  if (isIndex) return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  if (c === 'USD' || s.includes('-USD') || (!s.endsWith('.KS') && !s.endsWith('.KQ') && !isIndex)) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 4 : 2 });
  return '₩' + n.toLocaleString('ko-KR', { maximumFractionDigits: 0 });
}
function naverChart(code) { return 'https://finance.naver.com/item/main.naver?code=' + encodeURIComponent(code); }
function chart(s) {
  if (s.endsWith('.KS') || s.endsWith('.KQ')) return naverChart(s.replace(/\.(KS|KQ)$/,''));
  if (s === '^KS11') return 'https://finance.naver.com/sise/sise_index.naver?code=KOSPI';
  if (s === '^KQ11') return 'https://finance.naver.com/sise/sise_index.naver?code=KOSDAQ';
  return 'https://finance.yahoo.com/quote/' + encodeURIComponent(s);
}
module.exports.chart = chart;
module.exports.fmt = fmt;
module.exports.quote = quote;
module.exports.krSearch = krSearch;
