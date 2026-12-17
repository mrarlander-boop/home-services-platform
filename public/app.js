const state = {
  token: localStorage.getItem('hs_token') || '',
  user: null,
  categories: [],
  specialists: [],
  selectedCategory: 'all',
  authMode: 'login'
};

const STATUS_LABELS = {
  new: 'Новая заявка',
  accepted: 'Принята мастером',
  in_progress: 'В работе',
  completed: 'Завершена',
  cancelled: 'Отменена'
};

const ROLE_LABELS = {
  customer: 'Заказчик',
  specialist: 'Специалист',
  admin: 'Администратор'
};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 3200);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function categoryName(id) {
  const found = state.categories.find((c) => c.id === id);
  return found ? `${found.icon} ${found.name}` : id;
}

function renderAuthArea() {
  const area = document.getElementById('authArea');
  if (!state.user) {
    area.innerHTML = `<button class="btn btn-outline" id="openAuthBtn">Войти / Регистрация</button>`;
    document.getElementById('openAuthBtn').onclick = () => openModal('authModal');
    return;
  }
  area.innerHTML = `
    <span class="badge badge-cat">${ROLE_LABELS[state.user.role] || state.user.role}: ${state.user.name}</span>
    <button class="btn btn-sm btn-outline" id="logoutBtn">Выйти</button>
  `;
  document.getElementById('logoutBtn').onclick = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    state.token = '';
    state.user = null;
    localStorage.removeItem('hs_token');
    renderAuthArea();
    loadOrders();
    showToast('Вы вышли из аккаунта');
  };
}

function renderCategories() {
  const row = document.getElementById('categoriesRow');
  const pills = [{ id: 'all', name: 'Все услуги', icon: '🏠' }, ...state.categories];
  row.innerHTML = pills
    .map((c) => `<button class="cat-pill ${state.selectedCategory === c.id ? 'active' : ''}" data-cat="${c.id}">${c.icon} ${c.name}</button>`)
    .join('');

  row.querySelectorAll('.cat-pill').forEach((btn) => {
    btn.onclick = () => {
      state.selectedCategory = btn.dataset.cat;
      renderCategories();
      loadSpecialists();
    };
  });

  const select = document.getElementById('orderCategory');
  select.innerHTML = state.categories.map((c) => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
}

async function loadSpecialists() {
  const params = new URLSearchParams();
  const q = document.getElementById('searchInput').value.trim();
  const city = document.getElementById('cityFilter').value;
  const sort = document.getElementById('sortSelect').value;
  if (q) params.set('q', q);
  if (state.selectedCategory !== 'all') params.set('category', state.selectedCategory);
  if (city !== 'all') params.set('city', city);
  if (sort) params.set('sort', sort);
  if (document.getElementById('verifiedOnly').checked) params.set('verified', 'true');
  if (document.getElementById('availableOnly').checked) params.set('available', 'true');

  const data = await api(`/api/specialists?${params.toString()}`);
  state.specialists = data.specialists;
  document.getElementById('resultsMeta').textContent = `Найдено специалистов: ${data.total}`;

  const grid = document.getElementById('specialistsGrid');
  if (!data.specialists.length) {
    grid.innerHTML = `<div class="card">По выбранным фильтрам специалисты не найдены. Попробуйте изменить параметры поиска.</div>`;
    return;
  }

  grid.innerHTML = data.specialists.map((s) => `
    <article class="card spec-card">
      <div>
        <div class="spec-head">
          <div>
            <h3 class="spec-name">${s.name}</h3>
            <div class="spec-sub">${s.city} • стаж ${s.experienceYears} лет • ★ ${s.rating} (${s.reviewsCount})</div>
          </div>
          ${s.verified ? '<span class="badge badge-verified">Проверен</span>' : '<span class="badge badge-busy">На проверке</span>'}
        </div>
        <div style="margin: 10px 0;">
          <span class="badge badge-cat">${categoryName(s.category)}</span>
          ${s.available ? '' : '<span class="badge badge-busy">Занят</span>'}
        </div>
        <p class="spec-sub" style="color:#334155;">${s.bio}</p>
        <div class="tags">${s.services.map((srv) => `<span class="tag">${srv}</span>`).join('')}</div>
      </div>
      <div class="spec-foot">
        <div class="price">${s.pricePerHour.toLocaleString('ru-RU')} ₸ / час</div>
        <div class="spec-actions">
          <button class="btn btn-sm btn-outline" data-profile="${s.id}">Профиль</button>
          <button class="btn btn-sm btn-primary" data-order="${s.id}">Заказать</button>
        </div>
      </div>
    </article>
  `).join('');

  grid.querySelectorAll('[data-profile]').forEach((b) => {
    b.onclick = () => openSpecialistProfile(b.dataset.profile);
  });
  grid.querySelectorAll('[data-order]').forEach((b) => {
    b.onclick = () => openOrderDialog(b.dataset.order);
  });
}

async function openSpecialistProfile(id) {
  const { specialist: s, reviews } = await api(`/api/specialists/${id}`);
  const body = document.getElementById('specialistModalBody');
  body.innerHTML = `
    <div class="modal-head">
      <div>
        <h3>${s.name}</h3>
        <div class="spec-sub">${categoryName(s.category)} • ${s.city} • ★ ${s.rating} • выполнено заказов: ${s.completedJobs}</div>
      </div>
      <button class="close-btn" data-close="specialistModal">×</button>
    </div>
    <p>${s.bio}</p>
    <div class="tags" style="margin-bottom:14px;">${s.services.map((srv) => `<span class="tag">${srv}</span>`).join('')}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
      <strong class="price">${s.pricePerHour.toLocaleString('ru-RU')} ₸ / час</strong>
      <button class="btn btn-primary" id="modalOrderBtn">Оформить заказ этому мастеру</button>
    </div>
    <h4>Отзывы клиентов (${reviews.length})</h4>
    <div class="stack-form">
      ${reviews.length ? reviews.map((r) => `
        <div class="card" style="padding:12px;box-shadow:none;">
          <div style="display:flex;justify-content:space-between;">
            <strong>${r.authorName}</strong><span>★ ${r.rating}</span>
          </div>
          <div class="spec-sub" style="color:#1e293b;margin-top:4px;">${r.comment}</div>
        </div>
      `).join('') : '<div class="muted">Пока нет отзывов.</div>'}
    </div>
  `;
  body.querySelector('[data-close="specialistModal"]').onclick = () => closeModal('specialistModal');
  document.getElementById('modalOrderBtn').onclick = () => {
    closeModal('specialistModal');
    openOrderDialog(s.id);
  };
  openModal('specialistModal');
}

function openOrderDialog(specialistId = '') {
  if (!state.user) {
    showToast('Сначала войдите в аккаунт (можно выбрать демо-вход)');
    openModal('authModal');
    return;
  }
  document.getElementById('orderSpecialistId').value = specialistId || '';
  const spec = state.specialists.find((s) => s.id === specialistId);
  document.getElementById('orderModalTitle').textContent = spec ? `Заказ мастеру: ${spec.name}` : 'Открытая заявка на услуги';
  if (spec) {
    document.getElementById('orderCategory').value = spec.category;
    document.getElementById('orderCity').value = spec.city;
    document.getElementById('orderBudget').value = spec.pricePerHour * 2;
  }
  document.getElementById('orderDate').value = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  openModal('orderModal');
}

async function loadOrders() {
  const list = document.getElementById('ordersList');
  if (!state.user) {
    list.innerHTML = `<div class="card">Чтобы просматривать и управлять заказами, <button class="btn btn-sm btn-primary" id="inlineLogin">войдите в систему</button>.</div>`;
    document.getElementById('inlineLogin').onclick = () => openModal('authModal');
    return;
  }
  const { orders } = await api('/api/orders');
  if (!orders.length) {
    list.innerHTML = `<div class="card">Заказов пока нет.</div>`;
    return;
  }
  list.innerHTML = orders.map((o) => {
    const actions = [];
    if (state.user.role === 'specialist' || state.user.role === 'admin') {
      if (o.status === 'new') actions.push(`<button class="btn btn-sm btn-primary" data-act="accepted" data-id="${o.id}">Принять</button>`);
      if (o.status === 'accepted') actions.push(`<button class="btn btn-sm btn-primary" data-act="in_progress" data-id="${o.id}">В работу</button>`);
      if (o.status === 'in_progress') actions.push(`<button class="btn btn-sm btn-success" data-act="completed" data-id="${o.id}">Завершить</button>`);
    }
    if (['new', 'accepted', 'in_progress'].includes(o.status)) {
      actions.push(`<button class="btn btn-sm btn-danger" data-act="cancelled" data-id="${o.id}">Отменить</button>`);
    }

    const canReview = o.status === 'completed' && !o.reviewSubmitted && o.specialistId && (state.user.id === o.customerId || state.user.role === 'admin');
    return `
      <div class="card order-card">
        <div class="order-top">
          <div>
            <strong>${o.id}: ${o.title}</strong>
            <div class="spec-sub">${categoryName(o.category)} • ${o.city}, ${o.address} • дата: ${o.scheduledDate}</div>
            <div class="spec-sub">Заказчик: ${o.customerName} • Мастер: ${o.specialistName || 'Открытая заявка'}</div>
          </div>
          <div style="text-align:right;">
            <span class="status-pill status-${o.status}">${STATUS_LABELS[o.status] || o.status}</span>
            <div class="price" style="margin-top:6px;">${Number(o.budget).toLocaleString('ru-RU')} ₸</div>
          </div>
        </div>
        <div>${o.description}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">${actions.join('')}</div>
        ${canReview ? `
          <form class="review-form" data-order-review="${o.id}" style="display:flex;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border);">
            <select name="rating"><option value="5">5 ★</option><option value="4">4 ★</option><option value="3">3 ★</option><option value="2">2 ★</option><option value="1">1 ★</option></select>
            <input name="comment" placeholder="Ваш отзыв о работе мастера..." required style="flex:1;" />
            <button type="submit" class="btn btn-sm btn-primary">Оставить отзыв</button>
          </form>
        ` : ''}
      </div>
    `;
  }).join('');

  list.querySelectorAll('[data-act]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/orders/${btn.dataset.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: btn.dataset.act })
        });
        showToast('Статус заказа обновлён');
        loadOrders();
        loadSpecialists();
      } catch (e) {
        showToast(e.message);
      }
    };
  });

  list.querySelectorAll('.review-form').forEach((form) => {
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        await api('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            orderId: form.dataset.orderReview,
            rating: Number(form.rating.value),
            comment: form.comment.value
          })
        });
        showToast('Спасибо! Отзыв опубликован и рейтинг мастера обновлён');
        loadOrders();
        loadSpecialists();
      } catch (e) {
        showToast(e.message);
      }
    };
  });
}

async function loadAnalytics() {
  const stats = await api('/api/stats');
  document.getElementById('kpiGrid').innerHTML = `
    <div class="card"><div class="kpi-val">${stats.specialistsTotal}</div><div class="kpi-label">Всего специалистов (${stats.verifiedSpecialists} проверено)</div></div>
    <div class="card"><div class="kpi-val">${stats.ordersTotal}</div><div class="kpi-label">Заказов в системе</div></div>
    <div class="card"><div class="kpi-val">${stats.totalBudget.toLocaleString('ru-RU')} ₸</div><div class="kpi-label">Суммарный объём заявок</div></div>
    <div class="card"><div class="kpi-val">★ ${stats.avgRating}</div><div class="kpi-label">Средний рейтинг мастеров</div></div>
  `;

  const { specialists } = await api('/api/specialists');
  const isAdmin = state.user && state.user.role === 'admin';
  document.getElementById('adminSpecialistsList').innerHTML = specialists.map((s) => `
    <div class="admin-row">
      <div><strong>${s.name}</strong> <span class="spec-sub">(${s.city}, ${categoryName(s.category)})</span></div>
      <div style="display:flex;align-items:center;gap:10px;">
        <span class="badge ${s.verified ? 'badge-verified' : 'badge-busy'}">${s.verified ? 'Проверен' : 'Не проверен'}</span>
        ${isAdmin ? `<button class="btn btn-sm btn-outline" data-verify="${s.id}" data-next="${!s.verified}">${s.verified ? 'Снять отметку' : 'Подтвердить'}</button>` : ''}
      </div>
    </div>
  `).join('');

  document.querySelectorAll('[data-verify]').forEach((btn) => {
    btn.onclick = async () => {
      await api(`/api/specialists/${btn.dataset.verify}`, {
        method: 'PATCH',
        body: JSON.stringify({ verified: btn.dataset.next === 'true' })
      });
      showToast('Статус верификации обновлён');
      loadAnalytics();
      loadSpecialists();
    };
  });
}

function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function switchTab(tab) {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${tab}`));
  if (tab === 'orders') loadOrders();
  if (tab === 'analytics') loadAnalytics();
}

async function init() {
  document.querySelectorAll('[data-close]').forEach((b) => {
    b.onclick = () => closeModal(b.dataset.close);
  });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.onclick = () => switchTab(b.dataset.tab);
  });
  document.getElementById('openGeneralOrderBtn').onclick = () => openOrderDialog('');
  document.getElementById('createOrderFromTabBtn').onclick = () => openOrderDialog('');
  ['searchInput', 'cityFilter', 'sortSelect', 'verifiedOnly', 'availableOnly'].forEach((id) => {
    document.getElementById(id).addEventListener('input', loadSpecialists);
    document.getElementById(id).addEventListener('change', loadSpecialists);
  });

  document.getElementById('modeLoginBtn').onclick = () => {
    state.authMode = 'login';
    document.getElementById('modeLoginBtn').classList.add('active');
    document.getElementById('modeRegisterBtn').classList.remove('active');
    document.getElementById('registerFields').classList.add('hidden');
  };
  document.getElementById('modeRegisterBtn').onclick = () => {
    state.authMode = 'register';
    document.getElementById('modeRegisterBtn').classList.add('active');
    document.getElementById('modeLoginBtn').classList.remove('active');
    document.getElementById('registerFields').classList.remove('hidden');
  };

  document.querySelectorAll('.demo-login').forEach((btn) => {
    btn.onclick = async () => {
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: btn.dataset.email, password: btn.dataset.pass })
        });
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem('hs_token', res.token);
        closeModal('authModal');
        renderAuthArea();
        loadOrders();
        showToast(`Добро пожаловать, ${res.user.name}!`);
      } catch (e) {
        showToast(e.message);
      }
    };
  });

  document.getElementById('authForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const endpoint = state.authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = {
        email: document.getElementById('authEmail').value,
        password: document.getElementById('authPassword').value
      };
      if (state.authMode === 'register') {
        payload.name = document.getElementById('authName').value;
        payload.city = document.getElementById('authCity').value;
        payload.role = document.getElementById('authRole').value;
      }
      const res = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('hs_token', res.token);
      closeModal('authModal');
      renderAuthArea();
      loadOrders();
      loadSpecialists();
      showToast(`Вход выполнен: ${res.user.name}`);
    } catch (err) {
      showToast(err.message);
    }
  };

  document.getElementById('orderForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          specialistId: document.getElementById('orderSpecialistId').value || null,
          category: document.getElementById('orderCategory').value,
          title: document.getElementById('orderTitle').value,
          description: document.getElementById('orderDesc').value,
          city: document.getElementById('orderCity').value,
          address: document.getElementById('orderAddress').value,
          scheduledDate: document.getElementById('orderDate').value,
          budget: Number(document.getElementById('orderBudget').value)
        })
      });
      closeModal('orderModal');
      e.target.reset();
      showToast('Заявка успешно создана!');
      switchTab('orders');
    } catch (err) {
      showToast(err.message);
    }
  };

  if (state.token) {
    try {
      const me = await api('/api/auth/me');
      state.user = me.user;
    } catch {
      state.token = '';
      localStorage.removeItem('hs_token');
    }
  }
  const catRes = await api('/api/categories');
  state.categories = catRes.categories;
  renderAuthArea();
  renderCategories();
  await loadSpecialists();
}

init();
