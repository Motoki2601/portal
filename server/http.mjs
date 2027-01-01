import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { AppError, invalid } from './application.mjs';
import { createCommerceTools } from './tools.mjs';
import { serialize } from './firestore.mjs';

async function readJson(req, maxBytes) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw invalid('Content-Type must be application/json');
  const chunks = await new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', chunk => { size += chunk.length; if (size <= maxBytes) parts.push(chunk); });
    req.on('end', () => size > maxBytes ? reject(new AppError('INVALID_ARGUMENT', 'Body too large', 413)) : resolve(parts));
    req.on('error', reject);
  });
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw invalid('Invalid JSON'); }
}

export function createApi({ application, verifyToken, allowedOrigins, allowedUids, readLifeReading = null, readLifeSupplies = null, readLifeUpdates = null, readLifeWishlist = null, saveLifeWish = null, readLifeRecipes = null, readExpenses = null, readLifeInsights = null, explainersReader = null, readCalendar = null, alcoholReader = null, newsReader = null, log = () => {} }) {
  if (!allowedOrigins?.length || !allowedUids?.length) throw Error('Origins and uid allowlists must be configured');
  return createServer(async (req, res) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(serialize(body))); };
    try {
      const origin = req.headers.origin;
      if (origin && !allowedOrigins.includes(origin)) throw new AppError('FORBIDDEN', 'Origin is not allowed', 403);
      if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        if (!origin) throw invalid('Origin is required for preflight');
        const requestedHeaders = (req.headers['access-control-request-headers'] ?? '').toLowerCase().split(',').map(v => v.trim()).filter(Boolean);
        if (requestedHeaders.some(h => !['authorization', 'content-type'].includes(h)) || !['GET', 'POST'].includes(req.headers['access-control-request-method'])) throw invalid('Unsupported preflight');
        res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '7200' }); res.end(); return;
      }
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/health') { send(200, { status: 'ok' }); return; }
      const header = req.headers.authorization;
      if (typeof header !== 'string' || !/^Bearer \S{1,8192}$/.test(header)) throw new AppError('UNAUTHENTICATED', 'Firebase ID token is required', 401);
      let claims;
      try { claims = await verifyToken(header.slice(7)); }
      catch (error) {
        const invalidTokenCodes = ['auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired', 'auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found'];
        if (invalidTokenCodes.includes(error.code)) throw new AppError('UNAUTHENTICATED', 'Invalid Firebase ID token', 401);
        throw new AppError('UNAVAILABLE', 'Authentication service unavailable', 503, true);
      }
      const uid = claims?.uid;
      if (!allowedUids.includes(uid)) throw new AppError('FORBIDDEN', 'User is not allowed', 403);
      if (req.method === 'GET' && url.pathname === '/me') { send(200, { uid }); return; }
      if (req.method === 'GET' && url.pathname === '/life/reading') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readLifeReading) throw new AppError('UNAVAILABLE', 'Life reading is not configured', 503, true);
        send(200, { content: await readLifeReading() }); return;
      }
      if (req.method === 'GET' && url.pathname === '/life/supplies') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readLifeSupplies) throw new AppError('UNAVAILABLE', 'Life supplies is not configured', 503, true);
        send(200, await readLifeSupplies()); return;
      }
      if (req.method === 'GET' && url.pathname === '/life/updates') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readLifeUpdates) throw new AppError('UNAVAILABLE', 'Life updates is not configured', 503, true);
        send(200, await readLifeUpdates()); return;
      }
      if (req.method === 'GET' && url.pathname === '/life/wishlist') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readLifeWishlist) throw new AppError('UNAVAILABLE', 'Life wishlist is not configured', 503, true);
        send(200, await readLifeWishlist()); return;
      }
      if (req.method === 'POST' && url.pathname === '/life/wishlist') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!saveLifeWish) throw new AppError('UNAVAILABLE', 'Saving to Life is not configured', 503, true);
        send(200, await saveLifeWish(await readJson(req, 64 * 1024))); return;
      }
      if (req.method === 'GET' && url.pathname === '/life/recipes') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readLifeRecipes) throw new AppError('UNAVAILABLE', 'Life recipes is not configured', 503, true);
        send(200, await readLifeRecipes()); return;
      }
      if (req.method === 'GET' && url.pathname === '/life/expenses') {
        if (allowedUids.length !== 1) throw new AppError('FORBIDDEN', 'Requires a single owner', 403);
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readExpenses) throw new AppError('UNAVAILABLE', 'Expenses unavailable', 503, true);
        send(200, await readExpenses()); return;
      }
      if (req.method === 'GET' && url.pathname === '/life/insights') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readLifeInsights) throw new AppError('UNAVAILABLE', 'Life insights is not configured', 503, true);
        send(200, await readLifeInsights()); return;
      }
      const explainer = /^\/life\/explainers(?:\/([a-z0-9-]{1,80}))?$/.exec(url.pathname);
      if (req.method === 'GET' && explainer) {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!explainersReader) throw new AppError('UNAVAILABLE', 'Life explainers is not configured', 503, true);
        if (!explainer[1]) { send(200, await explainersReader.list()); return; }
        const page = await explainersReader.page(explainer[1]);
        if (!page) throw new AppError('NOT_FOUND', 'Explainer not found', 404);
        send(200, page); return;
      }
      const drinks = /^\/life\/alcohols(?:\/(\d{4}-\d{3,})\/photo)?$/.exec(url.pathname);
      if (req.method === 'GET' && drinks) {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!alcoholReader) throw new AppError('UNAVAILABLE', 'Alcohol reading is not configured', 503, true);
        if (!drinks[1]) { send(200, await alcoholReader.list()); return; }
        const image = await alcoholReader.photo(drinks[1]);
        if (!image) throw new AppError('NOT_FOUND', 'Photo not found', 404);
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' }); res.end(image); return;
      }
      const news = /^\/news\/(\d{4}-\d{2}-\d{2})$/.exec(url.pathname);
      if (req.method === 'GET' && (url.pathname === '/news' || news)) {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!newsReader) throw new AppError('UNAVAILABLE', 'News is not configured', 503, true);
        if (!news) { send(200, await newsReader.list()); return; }
        const page = await newsReader.page(news[1]);
        if (!page) throw new AppError('NOT_FOUND', 'News not found', 404);
        send(200, page); return;
      }
      if (req.method === 'GET' && url.pathname === '/calendar/events') {
        if (url.search) throw invalid('Query parameters are not accepted');
        if (!readCalendar) throw new AppError('UNAVAILABLE', 'Calendar is not configured', 503, true);
        send(200, await readCalendar()); return;
      }
      if (req.method === 'GET' && url.pathname === '/purchase-history') {
        for (const name of new Set(url.searchParams.keys())) if (url.searchParams.getAll(name).length !== 1) throw invalid('Repeated query parameter');
        send(200, await application.getPurchaseHistory(uid, Object.fromEntries(url.searchParams))); return;
      }
      if (req.method === 'GET' && ['/replenishment-candidates', '/replenishment-estimates'].includes(url.pathname)) {
        send(200, await application.getReplenishment(uid, Object.fromEntries(url.searchParams), url.pathname === '/replenishment-estimates')); return;
      }
      if (req.method === 'POST' && ['/user-observations', '/imports/amazon-csv', '/purchase-history/match-products', '/corrections', '/product-usage', '/recommendations', '/tools/call'].includes(url.pathname)) {
        if (url.search) throw invalid('Query parameters are not accepted');
        // Recommendations allow five researched alternatives and long URLs/text.
        // The tool envelope must accept the same payload as the direct route.
        const body = await readJson(req, ['/imports/amazon-csv', '/recommendations', '/tools/call'].includes(url.pathname) ? 256 * 1024 : 8192);
        if (url.pathname === '/tools/call') {
          if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['name', 'arguments'].includes(k))) throw invalid('Invalid tool call');
          send(200, await createCommerceTools({ application, uid, requestId }).execute(body.name, body.arguments)); return;
        }
        const operation = { '/imports/amazon-csv': 'importAmazonCsv', '/purchase-history/match-products': 'matchProducts', '/user-observations': 'recordState', '/corrections': 'correctRecord', '/product-usage': 'recordUsage', '/recommendations': 'saveRecommendation' }[url.pathname];
        send(200, await application[operation](uid, body, requestId)); return;
      }
      throw new AppError('NOT_FOUND', 'Operation not found', 404);
    } catch (error) {
      const known = error instanceof AppError;
      const code = known ? error.code : 'INTERNAL';
      // Never log token, body, personal identifiers, or raw exception messages. `logReason` is
      // written for the log: it names a file, an entry number and a known field, never a value.
      log({ requestId, code, ...(error?.logReason && { reason: error.logReason }) });
      send(known ? error.status : 500, { code, message: known ? error.message : 'Internal error', retryable: known ? error.retryable : true, requestId });
    }
  });
}
