const https = require('https');
const http = require('http');

function send(res, data, status = 200) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(data));
}

function fetchText(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
        'Accept': headers.accept || '*/*',
        'Referer': headers.referer || 'https://finance.naver.com/',
        'Cache-Control': 'no-cache'
      },
      timeout: 12000
    }, r => {
      let chunks = '';
      r.setEncoding('utf8');
      r.on('data', d => chunks += d);
      r.on('end', () => {
        if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
          const next = new URL(r.headers.location, url).toString();
          fetchText(next, headers).then(resolve).catch(reject);
        } else if (r.statusCode >= 400) {
          reject(new Error('HTTP ' + r.statusCode));
        } else {
          resolve(chunks);
        }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
  });
}

function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

module.exports = { send, fetchText, decode };
