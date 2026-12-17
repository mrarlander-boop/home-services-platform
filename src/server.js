const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { JsonStore } = require('./db');
const { hashPassword, verifyPassword, createSessionToken } = require('./auth');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const ALLOWED_TRANSITIONS = {
  new: new Set(['accepted', 'cancelled']),
  accepted: new Set(['in_progress', 'cancelled']),
  in_progress: new Set(['completed', 'cancelled']),
  completed: new Set(),
  cancelled: new Set()
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 1024 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function createServer(options = {}) {
  const dbPath = options.dbPath || process.env.DB_PATH || path.join(__dirname, '..', 'data', 'db.json');
  const publicDir = options.publicDir || path.join(__dirname, '..', 'public');
  const store = new JsonStore(dbPath);
  const sessions = new Map();

  function getAuthUser(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    const userId = sessions.get(token);
    if (!userId) return null;
    return store.data.users.find((u) => u.id === userId) || null;
  }

  function recalculateSpecialistRating(specialistId) {
    const spec = store.data.specialists.find((s) => s.id === specialistId);
    if (!spec) return;
    const specReviews = store.data.reviews.filter((r) => r.specialistId === specialistId);
    spec.reviewsCount = specReviews.length;
    if (specReviews.length > 0) {
      const avg = specReviews.reduce((acc, r) => acc + Number(r.rating), 0) / specReviews.length;
      spec.rating = Math.round(avg * 10) / 10;
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = url.pathname;
      const method = req.method;

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'home-services-platform',
          specialists: store.data.specialists.length,
          orders: store.data.orders.length
        });
      }

      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const phone = String(body.phone || '').trim();
        const city = String(body.city || 'Астана').trim();
        const role = body.role === 'specialist' ? 'specialist' : 'customer';

        if (!name || !email || password.length < 4) {
          return sendJson(res, 400, { error: 'Укажите имя, корректный email и пароль (минимум 4 символа)' });
        }
        if (store.data.users.some((u) => u.email === email)) {
          return sendJson(res, 409, { error: 'Пользователь с таким email уже зарегистрирован' });
        }

        store.data.counters.user += 1;
        const userId = `user-${store.data.counters.user}`;
        let specialistId = null;

        if (role === 'specialist') {
          const category = String(body.category || 'plumbing');
          const pricePerHour = Number(body.pricePerHour) || 5000;
          specialistId = `spec-${store.data.specialists.length + 1}`;
          store.data.specialists.push({
            id: specialistId,
            name,
            category,
            city,
            pricePerHour,
            experienceYears: Number(body.experienceYears) || 2,
            rating: 5.0,
            reviewsCount: 0,
            completedJobs: 0,
            verified: false,
            available: true,
            bio: String(body.bio || 'Новый специалист на платформе МастерРядом.'),
            services: Array.isArray(body.services) && body.services.length > 0 ? body.services : ['Базовый выезд и диагностика']
          });
        }

        const user = {
          id: userId,
          name,
          email,
          phone,
          city,
          role,
          specialistId,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString()
        };
        store.data.users.push(user);
        store.save();

        const token = createSessionToken();
        sessions.set(token, user.id);
        return sendJson(res, 201, { token, user: sanitizeUser(user) });
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const user = store.data.users.find((u) => u.email === email);
        if (!user || !verifyPassword(password, user.passwordHash)) {
          return sendJson(res, 401, { error: 'Неверный email или пароль' });
        }
        const token = createSessionToken();
        sessions.set(token, user.id);
        return sendJson(res, 200, { token, user: sanitizeUser(user) });
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const header = req.headers.authorization || '';
        if (header.startsWith('Bearer ')) sessions.delete(header.slice(7).trim());
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация' });
        return sendJson(res, 200, { user: sanitizeUser(user) });
      }

      if (pathname === '/api/categories' && method === 'GET') {
        return sendJson(res, 200, { categories: store.data.categories });
      }

      if (pathname === '/api/specialists' && method === 'GET') {
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const category = (url.searchParams.get('category') || '').trim();
        const city = (url.searchParams.get('city') || '').trim().toLowerCase();
        const minRating = Number(url.searchParams.get('minRating') || 0);
        const maxPrice = Number(url.searchParams.get('maxPrice') || 0);
        const verified = url.searchParams.get('verified');
        const available = url.searchParams.get('available');
        const sort = url.searchParams.get('sort') || 'rating';

        let items = store.data.specialists.filter((s) => {
          if (category && category !== 'all' && s.category !== category) return false;
          if (city && city !== 'all' && s.city.toLowerCase() !== city) return false;
          if (minRating > 0 && s.rating < minRating) return false;
          if (maxPrice > 0 && s.pricePerHour > maxPrice) return false;
          if (verified === 'true' && !s.verified) return false;
          if (available === 'true' && !s.available) return false;
          if (q) {
            const hay = `${s.name} ${s.bio} ${s.city} ${s.services.join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        items = [...items].sort((a, b) => {
          if (sort === 'price_asc') return a.pricePerHour - b.pricePerHour;
          if (sort === 'price_desc') return b.pricePerHour - a.pricePerHour;
          if (sort === 'experience') return b.experienceYears - a.experienceYears;
          if (sort === 'reviews') return b.reviewsCount - a.reviewsCount;
          return b.rating - a.rating || b.completedJobs - a.completedJobs;
        });

        return sendJson(res, 200, { specialists: items, total: items.length });
      }

      const specMatch = pathname.match(/^\/api\/specialists\/([^/]+)$/);
      if (specMatch && method === 'GET') {
        const spec = store.data.specialists.find((s) => s.id === specMatch[1]);
        if (!spec) return sendJson(res, 404, { error: 'Специалист не найден' });
        const reviews = store.data.reviews.filter((r) => r.specialistId === spec.id);
        return sendJson(res, 200, { specialist: spec, reviews });
      }

      if (specMatch && method === 'PATCH') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация' });
        const spec = store.data.specialists.find((s) => s.id === specMatch[1]);
        if (!spec) return sendJson(res, 404, { error: 'Специалист не найден' });
        const body = await readJsonBody(req);

        const isAdmin = user.role === 'admin';
        const isOwnSpecialist = user.role === 'specialist' && user.specialistId === spec.id;
        if (!isAdmin && !isOwnSpecialist) {
          return sendJson(res, 403, { error: 'Недостаточно прав для изменения профиля специалиста' });
        }

        if (isAdmin && typeof body.verified === 'boolean') {
          spec.verified = body.verified;
        }
        if (typeof body.available === 'boolean') spec.available = body.available;
        if (typeof body.bio === 'string' && body.bio.trim()) spec.bio = body.bio.trim();
        if (Number(body.pricePerHour) > 0) spec.pricePerHour = Number(body.pricePerHour);
        store.save();
        return sendJson(res, 200, { specialist: spec });
      }

      if (pathname === '/api/orders' && method === 'GET') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация для просмотра заказов' });
        let orders = store.data.orders;
        if (user.role === 'customer') {
          orders = orders.filter((o) => o.customerId === user.id);
        } else if (user.role === 'specialist') {
          orders = orders.filter((o) => o.specialistId === user.specialistId || o.specialistId === null);
        }
        orders = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return sendJson(res, 200, { orders });
      }

      if (pathname === '/api/orders' && method === 'POST') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Войдите в систему, чтобы оформить заказ' });
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        const description = String(body.description || '').trim();
        const category = String(body.category || '').trim();
        const city = String(body.city || user.city || 'Астана').trim();
        const address = String(body.address || '').trim();
        const scheduledDate = String(body.scheduledDate || '').trim();
        const budget = Number(body.budget);
        const specialistId = body.specialistId ? String(body.specialistId) : null;

        if (!title || !category || !address || !scheduledDate || !(budget > 0)) {
          return sendJson(res, 400, { error: 'Заполните тему, категорию, адрес, дату и положительный бюджет' });
        }

        let specialistName = null;
        if (specialistId) {
          const spec = store.data.specialists.find((s) => s.id === specialistId);
          if (!spec) return sendJson(res, 404, { error: 'Выбранный специалист не найден' });
          specialistName = spec.name;
        }

        store.data.counters.order += 1;
        const now = new Date().toISOString();
        const order = {
          id: `ORD-${store.data.counters.order}`,
          customerId: user.id,
          customerName: user.name,
          specialistId,
          specialistName,
          category,
          title,
          description: description || title,
          city,
          address,
          scheduledDate,
          budget,
          status: 'new',
          reviewSubmitted: false,
          createdAt: now,
          updatedAt: now
        };
        store.data.orders.push(order);
        store.save();
        return sendJson(res, 201, { order });
      }

      const statusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
      if (statusMatch && method === 'PATCH') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация' });
        const order = store.data.orders.find((o) => o.id === statusMatch[1]);
        if (!order) return sendJson(res, 404, { error: 'Заказ не найден' });

        const body = await readJsonBody(req);
        const nextStatus = String(body.status || '').trim();
        const allowedNext = ALLOWED_TRANSITIONS[order.status];
        if (!allowedNext || !allowedNext.has(nextStatus)) {
          return sendJson(res, 400, { error: `Недопустимый переход статуса из '${order.status}' в '${nextStatus}'` });
        }

        if (nextStatus === 'cancelled') {
          const canCancel = user.role === 'admin'
            || (user.role === 'customer' && order.customerId === user.id)
            || (user.role === 'specialist' && order.specialistId === user.specialistId);
          if (!canCancel) return sendJson(res, 403, { error: 'Нет прав на отмену заказа' });
        } else {
          if (user.role !== 'specialist' && user.role !== 'admin') {
            return sendJson(res, 403, { error: 'Только специалист или администратор может продвигать статус заказа' });
          }
          if (user.role === 'specialist') {
            if (order.specialistId === null && nextStatus === 'accepted') {
              const spec = store.data.specialists.find((s) => s.id === user.specialistId);
              order.specialistId = user.specialistId;
              order.specialistName = spec ? spec.name : user.name;
            } else if (order.specialistId !== user.specialistId) {
              return sendJson(res, 403, { error: 'Заказ закреплён за другим специалистом' });
            }
          }
        }

        order.status = nextStatus;
        order.updatedAt = new Date().toISOString();
        if (nextStatus === 'completed' && order.specialistId) {
          const spec = store.data.specialists.find((s) => s.id === order.specialistId);
          if (spec) spec.completedJobs += 1;
        }
        store.save();
        return sendJson(res, 200, { order });
      }

      if (pathname === '/api/reviews' && method === 'POST') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация' });
        const body = await readJsonBody(req);
        const orderId = String(body.orderId || '').trim();
        const rating = Number(body.rating);
        const comment = String(body.comment || '').trim();

        const order = store.data.orders.find((o) => o.id === orderId);
        if (!order) return sendJson(res, 404, { error: 'Заказ не найден' });
        if (order.customerId !== user.id && user.role !== 'admin') {
          return sendJson(res, 403, { error: 'Оставить отзыв может только заказчик данного заказа' });
        }
        if (order.status !== 'completed') {
          return sendJson(res, 400, { error: 'Отзыв можно оставить только после завершения заказа' });
        }
        if (order.reviewSubmitted || store.data.reviews.some((r) => r.orderId === orderId)) {
          return sendJson(res, 409, { error: 'Отзыв по этому заказу уже оставлен' });
        }
        if (!order.specialistId) {
          return sendJson(res, 400, { error: 'У заказа не назначен специалист' });
        }
        if (!(rating >= 1 && rating <= 5) || comment.length < 3) {
          return sendJson(res, 400, { error: 'Укажите оценку от 1 до 5 и текст отзыва (минимум 3 символа)' });
        }

        store.data.counters.review += 1;
        const review = {
          id: `REV-${store.data.counters.review}`,
          orderId,
          specialistId: order.specialistId,
          authorName: user.name,
          rating,
          comment,
          createdAt: new Date().toISOString()
        };
        store.data.reviews.unshift(review);
        order.reviewSubmitted = true;
        recalculateSpecialistRating(order.specialistId);
        store.save();

        const updatedSpec = store.data.specialists.find((s) => s.id === order.specialistId);
        return sendJson(res, 201, { review, specialist: updatedSpec });
      }

      if (pathname === '/api/stats' && method === 'GET') {
        const byStatus = { new: 0, accepted: 0, in_progress: 0, completed: 0, cancelled: 0 };
        let totalBudget = 0;
        for (const o of store.data.orders) {
          byStatus[o.status] = (byStatus[o.status] || 0) + 1;
          totalBudget += Number(o.budget) || 0;
        }
        const avgRating = store.data.specialists.length
          ? Math.round((store.data.specialists.reduce((acc, s) => acc + s.rating, 0) / store.data.specialists.length) * 100) / 100
          : 0;
        return sendJson(res, 200, {
          specialistsTotal: store.data.specialists.length,
          verifiedSpecialists: store.data.specialists.filter((s) => s.verified).length,
          ordersTotal: store.data.orders.length,
          totalBudget,
          avgRating,
          byStatus
        });
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'Маршрут API не найден' });
      }

      // Static files
      const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const fullPath = path.resolve(publicDir, safeRel);
      if (!fullPath.startsWith(path.resolve(publicDir)) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        return sendJson(res, 404, { error: 'Ресурс не найден' });
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    } catch (err) {
      if (err.message === 'INVALID_JSON') return sendJson(res, 400, { error: 'Некорректный JSON в теле запроса' });
      if (err.message === 'PAYLOAD_TOO_LARGE') return sendJson(res, 413, { error: 'Слишком большой запрос' });
      return sendJson(res, 500, { error: 'Внутренняя ошибка сервера' });
    }
  });

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.listen(port, () => {
    console.log(`МастерРядом запущен: http://localhost:${port}`);
  });
}

module.exports = { createServer };
