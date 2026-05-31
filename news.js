const { send, fetchText, decode } = require('./_common');

module.exports = async function handler(req, res) {
  try {
    const q = encodeURIComponent('주식 증시 코스피 코스닥 삼성전자 SK하이닉스 환율 금리 미국주식');
    const xml = await fetchText(`https://news.google.com/rss/search?q=${q}&hl=ko&gl=KR&ceid=KR:ko`, { accept: 'application/rss+xml,text/xml' });
    const blocks = [...xml.matchAll(/<item>[\s\S]*?<\/item>/g)].slice(0, 40);
    const get = (b, t) => {
      const m = b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, 'i'));
      return m ? decode(m[1]) : '';
    };
    const items = blocks.map(m => {
      const b = m[0];
      return {
        title: get(b, 'title'),
        link: get(b, 'link'),
        pubDate: get(b, 'pubDate'),
        source: get(b, 'source') || 'Google News'
      };
    }).filter(x => x.title && x.link);
    send(res, { ok: true, count: items.length, items, updatedAt: new Date().toISOString() });
  } catch (e) {
    send(res, { ok: false, error: e.message || String(e), items: [] }, 502);
  }
};
