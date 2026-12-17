const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../src/server');

async function startTestApp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-test-'));
  const dbPath = path.join(tmpDir, 'db.json');
  const server = createServer({ dbPath });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { server, baseUrl, dbPath, tmpDir };
}

async function req(baseUrl, pathname, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const res = await fetch(`${baseUrl}${pathname}`, { ...options, headers });
  const body = await res.json();
  return { status: res.status, body };
}

test('Полный цикл работы веб-платформы поиска специалистов и заказа бытовых услуг', async (t) => {
  const { server, baseUrl, dbPath, tmpDir } = await startTestApp();
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // 1. Health & Categories
  const health = await req(baseUrl, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
  assert.ok(health.body.specialists >= 12);

  const cats = await req(baseUrl, '/api/categories');
  assert.equal(cats.status, 200);
  assert.equal(cats.body.categories.length, 6);

  // 2. Поиск и фильтрация специалистов
  const filtered = await req(baseUrl, '/api/specialists?category=plumbing&city=Астана&verified=true');
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.total, 1);
  assert.equal(filtered.body.specialists[0].id, 'spec-1');

  const sortedByPrice = await req(baseUrl, '/api/specialists?sort=price_asc');
  assert.ok(sortedByPrice.body.specialists[0].pricePerHour <= sortedByPrice.body.specialists[1].pricePerHour);

  // 3. Регистрация нового заказчика и ошибка дубликата email
  const reg = await req(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Тимур Заказчик',
      email: 'timur@test.kz',
      password: 'secret',
      city: 'Астана',
      role: 'customer'
    })
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.token);
  const custToken = reg.body.token;

  const dupReg = await req(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Dup', email: 'timur@test.kz', password: 'secret' })
  });
  assert.equal(dupReg.status, 409);

  // 4. Защита неавторизованных и валидация заказа
  const unauthOrder = await req(baseUrl, '/api/orders', { method: 'POST', body: JSON.stringify({}) });
  assert.equal(unauthOrder.status, 401);

  const badOrder = await req(baseUrl, '/api/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ title: '' })
  });
  assert.equal(badOrder.status, 400);

  // 5. Создание заказа специалисту spec-1
  const created = await req(baseUrl, '/api/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      specialistId: 'spec-1',
      category: 'plumbing',
      title: 'Подключение посудомоечной машины',
      description: 'Вывести тройник и подключить слив',
      city: 'Астана',
      address: 'пр. Мангилик Ел 20',
      scheduledDate: '2026-12-21',
      budget: 12000
    })
  });
  assert.equal(created.status, 201);
  const orderId = created.body.order.id;
  assert.equal(created.body.order.status, 'new');

  // 6. Вход специалиста и жизненный цикл заказа: new -> accepted -> in_progress -> completed
  const masterLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'master@demo.kz', password: 'demo123' })
  });
  assert.equal(masterLogin.status, 200);
  const masterToken = masterLogin.body.token;

  // Заказчик не может перевести заказ в accepted
  const custAccept = await req(baseUrl, `/api/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ status: 'accepted' })
  });
  assert.equal(custAccept.status, 403);

  // Неверный переход new -> completed запрещён
  const invalidSkip = await req(baseUrl, `/api/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${masterToken}` },
    body: JSON.stringify({ status: 'completed' })
  });
  assert.equal(invalidSkip.status, 400);

  for (const nextStatus of ['accepted', 'in_progress', 'completed']) {
    const tr = await req(baseUrl, `/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${masterToken}` },
      body: JSON.stringify({ status: nextStatus })
    });
    assert.equal(tr.status, 200);
    assert.equal(tr.body.order.status, nextStatus);
  }

  // 7. Отзыв заказчика после завершения + защита от дубликата отзыва
  const rev = await req(baseUrl, '/api/reviews', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ orderId, rating: 5, comment: 'Всё подключено идеально!' })
  });
  assert.equal(rev.status, 201);
  assert.equal(rev.body.specialist.reviewsCount, 3);

  const dupRev = await req(baseUrl, '/api/reviews', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ orderId, rating: 4, comment: 'Повторный отзыв' })
  });
  assert.equal(dupRev.status, 409);

  // 8. Админ подтверждает верификацию специалиста spec-7 и проверка сохранения на диск
  const adminLogin = await req(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@demo.kz', password: 'admin123' })
  });
  assert.equal(adminLogin.status, 200);

  const verifyRes = await req(baseUrl, '/api/specialists/spec-7', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminLogin.body.token}` },
    body: JSON.stringify({ verified: true })
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.specialist.verified, true);

  // Проверка персистентности в db.json
  const persisted = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  assert.ok(persisted.orders.some((o) => o.id === orderId && o.status === 'completed'));
  assert.equal(persisted.specialists.find((s) => s.id === 'spec-7').verified, true);
});
