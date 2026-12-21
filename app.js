(() => {
  'use strict';

  const KEY = 'expirymate.items.v1';
  const CATS = {
    medicine: { label: 'Medicine', icon: '💊' },
    food: { label: 'Food', icon: '🥫' },
    document: { label: 'Document', icon: '📄' },
    other: { label: 'Other', icon: '📦' },
  };
  const SOON_DAYS = 30;
  const REMIND_DAYS = 3;

  const $ = (sel) => document.querySelector(sel);
  const listEl = $('#list');
  const emptyEl = $('#empty');
  const tabsEl = $('#tabs');
  const searchEl = $('#search');
  const sheet = $('#sheet');
  const form = $('#form');
  const fName = $('#fName');
  const fDate = $('#fDate');
  const fNote = $('#fNote');
  const delBtn = $('#delBtn');
  const sheetTitle = $('#sheetTitle');
  const notifyBtn = $('#notifyBtn');

  let items = load();
  let filter = 'all';
  let editingId = null;

  /* ---------- storage ---------- */
  function uid() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function offset(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return iso(d);
  }
  function seed() {
    const now = Date.now();
    const list = [
      { id: uid(), name: 'Vitamin D3 tablets', cat: 'medicine', date: offset(6), note: 'Bathroom cabinet', created: now },
      { id: uid(), name: 'Vehicle insurance', cat: 'document', date: offset(48), note: 'Renew online', created: now },
      { id: uid(), name: 'Opened peanut butter', cat: 'food', date: offset(-1), note: 'Kitchen shelf', created: now },
    ];
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (_) {}
    return list;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return seed();
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (_) {}
  }

  /* ---------- dates ---------- */
  const MS = 86400000;
  function startOfDay(d) {
    const c = new Date(d);
    c.setHours(0, 0, 0, 0);
    return c;
  }
  function daysLeft(dateStr) {
    const target = new Date(dateStr + 'T00:00:00');
    return Math.round((startOfDay(target) - startOfDay(new Date())) / MS);
  }
  function fmtDate(dateStr) {
    const t = new Date(dateStr + 'T00:00:00');
    return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function statusOf(d) {
    if (d < 0) return 'expired';
    return d <= SOON_DAYS ? 'soon' : 'safe';
  }
  function badgeText(d) {
    if (d < 0) return 'Expired ' + (-d) + (d === -1 ? ' day ago' : ' days ago');
    if (d === 0) return 'Expires today';
    if (d === 1) return 'Expires tomorrow';
    return 'In ' + d + ' days';
  }

  /* ---------- render ---------- */
  function render() {
    const q = searchEl.value.trim().toLowerCase();
    const all = items.map((it) => Object.assign({}, it, { d: daysLeft(it.date) }));
    const counts = { expired: 0, soon: 0, safe: 0 };
    all.forEach((x) => { counts[statusOf(x.d)]++; });

    $('#cExpired').textContent = counts.expired;
    $('#cSoon').textContent = counts.soon;
    $('#cSafe').textContent = counts.safe;

    tabsEl.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.filter === filter;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });

    const shown = all
      .filter((x) => (filter === 'all' || statusOf(x.d) === filter))
      .filter((x) => !q || x.name.toLowerCase().includes(q) || (x.note || '').toLowerCase().includes(q))
      .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

    listEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    shown.forEach((x) => frag.appendChild(card(x)));
    listEl.appendChild(frag);

    emptyEl.hidden = shown.length > 0;
    emptyEl.querySelector('p').textContent = all.length === 0
      ? 'No items yet. Tap + to save your first expiry date.'
      : 'No items in this view. Try "All" or clear the search.';
  }

  function card(x) {
    const sev = statusOf(x.d);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'item sev-' + sev;
    el.dataset.id = x.id;

    const ico = document.createElement('span');
    ico.className = 'ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.textContent = (CATS[x.cat] || CATS.other).icon;

    const meta = document.createElement('span');
    meta.className = 'meta';
    const name = document.createElement('strong');
    name.textContent = x.name;
    const sub = document.createElement('small');
    const cat = CATS[x.cat] || CATS.other;
    sub.textContent = fmtDate(x.date) + ' · ' + cat.label + (x.note ? ' · ' + x.note : '');
    meta.append(name, sub);

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = badgeText(x.d);

    el.append(ico, meta, badge);
    el.addEventListener('click', () => openSheet(x.id));
    return el;
  }

  /* ---------- add / edit sheet ---------- */
  function openSheet(id) {
    const it = id ? items.find((i) => i.id === id) : null;
    editingId = it ? it.id : null;
    sheetTitle.textContent = it ? 'Edit item' : 'Add item';
    fName.value = it ? it.name : '';
    fDate.value = it ? it.date : offset(SOON_DAYS);
    fNote.value = it ? (it.note || '') : '';
    const cat = it ? (it.cat || 'other') : 'medicine';
    form.querySelectorAll('input[name="cat"]').forEach((r) => { r.checked = r.value === cat; });
    delBtn.hidden = !it;
    sheet.showModal();
    setTimeout(() => fName.focus(), 40);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = fName.value.trim();
    if (!name || !fDate.value || isNaN(daysLeft(fDate.value))) {
      if (!name) fName.focus(); else fDate.focus();
      return;
    }
    const checked = form.querySelector('input[name="cat"]:checked');
    const data = {
      name,
      cat: checked ? checked.value : 'other',
      date: fDate.value,
      note: fNote.value.trim(),
    };
    if (editingId) {
      const it = items.find((i) => i.id === editingId);
      if (it) {
        Object.assign(it, data);
        delete it.lastNotified;
      }
    } else {
      items.push(Object.assign({ id: uid(), created: Date.now() }, data));
    }
    persist();
    render();
    sheet.close();
    checkReminders();
  });

  delBtn.addEventListener('click', () => {
    if (!editingId) return;
    const it = items.find((i) => i.id === editingId);
    if (!confirm('Delete "' + (it ? it.name : 'this item') + '"?')) return;
    items = items.filter((i) => i.id !== editingId);
    persist();
    render();
    sheet.close();
  });

  $('#cancelBtn').addEventListener('click', () => sheet.close());
  $('#addBtn').addEventListener('click', () => openSheet(null));
  searchEl.addEventListener('input', render);
  tabsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !b.dataset.filter) return;
    filter = b.dataset.filter;
    render();
  });

  /* ---------- reminders ---------- */
  function notifySupported() {
    return 'Notification' in window;
  }
  function syncNotifyBtn() {
    if (!notifySupported()) {
      notifyBtn.hidden = true;
      return;
    }
    const p = Notification.permission;
    notifyBtn.textContent = p === 'granted' ? 'Reminders on' : p === 'denied' ? 'Reminders blocked' : 'Enable reminders';
    notifyBtn.classList.toggle('on', p === 'granted');
    notifyBtn.disabled = p === 'denied';
  }
  notifyBtn.addEventListener('click', async () => {
    if (!notifySupported()) return;
    try {
      const p = await Notification.requestPermission();
      syncNotifyBtn();
      if (p === 'granted') checkReminders();
    } catch (_) {}
  });

  async function showNote(title, body, tag) {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, { body, tag, icon: './icon.svg', badge: './icon.svg' });
      return true;
    } catch (_) {
      try {
        new Notification(title, { body, tag, icon: './icon.svg' });
        return true;
      } catch (_e) {
        return false;
      }
    }
  }

  let checking = false;
  async function checkReminders() {
    if (checking || !notifySupported() || Notification.permission !== 'granted') return;
    checking = true;
    const today = iso(new Date());
    try {
      for (const it of items) {
        const d = daysLeft(it.date);
        if (d > REMIND_DAYS || it.lastNotified === today) continue;
        const body = d < 0
          ? 'Expired ' + (-d) + (d === -1 ? ' day ago' : ' days ago') + '. Check and replace it.'
          : d === 0
            ? 'Expires today.'
            : 'Expires in ' + d + (d === 1 ? ' day.' : ' days.');
        const ok = await showNote(it.name, body, it.id);
        if (ok) {
          it.lastNotified = today;
          persist();
        }
      }
    } finally {
      checking = false;
    }
  }

  /* ---------- boot ---------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      render();
      checkReminders();
    }
  });
  syncNotifyBtn();
  render();
  setInterval(checkReminders, 60000);
})();
