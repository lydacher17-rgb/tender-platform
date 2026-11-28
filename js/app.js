import { INITIAL_LOTS, INITIAL_BIDS, INITIAL_DOCS, INITIAL_DEADLINES } from './data.js';
import {
  formatCurrency,
  createSkeletonCards,
  renderLotCard,
  renderLotTableRow,
  renderBidRow,
  renderDocRow,
  renderDeadlineCard,
  renderLotDetailContent
} from './renderer.js';

const ITEMS_PER_PAGE = 6;

const state = {
  lots: [...INITIAL_LOTS],
  bids: [...INITIAL_BIDS],
  docs: [...INITIAL_DOCS],
  deadlines: [...INITIAL_DEADLINES],
  activeSection: 'lots',
  searchQuery: '',
  selectedLaw: 'all',
  selectedStatuses: new Set(['active', 'review', 'completed']),
  viewMode: 'cards',
  sortBy: 'deadline-asc',
  currentPage: 1,
  selectedLotId: null
};

let lastFocusedBeforeModal = null;

// --- 1. Темы, системные настройки и динамический акцентный цвет ---
function initThemeAndAccent() {
  const themeButtons = document.querySelectorAll('[data-set-theme]');
  const accentPicker = document.getElementById('accent-picker');

  const updateThemeButtons = (activeTheme) => {
    themeButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.setTheme === activeTheme));
    });
  };

  const applyTheme = (theme, persist = false) => {
    document.documentElement.setAttribute('data-theme', theme);
    updateThemeButtons(theme);
    if (persist) {
      localStorage.setItem('tender_theme', theme);
    }
  };

  const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
  updateThemeButtons(currentTheme);

  themeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.setTheme, true);
      showToast(`Тема изменена на «${btn.textContent}»`, 'info');
    });
  });

  // Отслеживание системной темы в реальном времени, если пользователь не выбрал вручную
  const mediaDark = window.matchMedia('(prefers-color-scheme: dark)');
  mediaDark.addEventListener('change', (e) => {
    if (!localStorage.getItem('tender_theme')) {
      applyTheme(e.matches ? 'dark' : 'light', false);
    }
  });

  // Инициализация акцентного цвета (HEX -> RGB)
  const applyAccentHex = (hex, persist = false) => {
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    document.documentElement.style.setProperty('--accent-color', hex);
    document.documentElement.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
    if (persist) {
      localStorage.setItem('tender_accent', hex);
    }
  };

  const savedAccent = localStorage.getItem('tender_accent');
  if (savedAccent) {
    accentPicker.value = savedAccent;
    applyAccentHex(savedAccent, false);
  }

  accentPicker.addEventListener('input', (e) => {
    applyAccentHex(e.target.value, true);
  });
}

// --- 2. Toast-уведомления ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast-item toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3500);
}

// --- 3. Счётчики и аналитика в боковой панели ---
function animateCounter(el, targetValue, isCurrency = false) {
  const duration = 500;
  const start = 0;
  const startTime = performance.now();

  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const current = Math.round(start + (targetValue - start) * progress);
    el.textContent = isCurrency ? formatCurrency(current) : String(current);
    if (progress < 1) {
      requestAnimationFrame(step);
    }
  }
  requestAnimationFrame(step);
}

function updateSummaryCounters() {
  document.getElementById('nav-count-lots').textContent = String(state.lots.length);
  document.getElementById('nav-count-bids').textContent = String(state.bids.length);
  document.getElementById('nav-count-docs').textContent = String(state.docs.length);
  document.getElementById('nav-count-deadlines').textContent = String(state.deadlines.length);

  const activeLots = state.lots.filter((l) => l.status === 'active');
  const totalNmck = activeLots.reduce((acc, l) => acc + l.nmck, 0);
  const urgentCount = state.deadlines.filter((d) => d.status === 'urgent').length;

  animateCounter(document.getElementById('kpi-total-nmck'), totalNmck, true);
  animateCounter(document.getElementById('kpi-open-lots'), activeLots.length, false);
  animateCounter(document.getElementById('kpi-urgent-deadlines'), urgentCount, false);
}

// --- 4. Фильтрация, сортировка и пагинация с URL ---
function getFilteredAndSortedLots() {
  const query = state.searchQuery.trim().toLowerCase();

  const filtered = state.lots.filter((lot) => {
    const matchesLaw = state.selectedLaw === 'all' || lot.law === state.selectedLaw;
    const matchesStatus = state.selectedStatuses.has(lot.status);
    const matchesQuery =
      !query ||
      lot.id.toLowerCase().includes(query) ||
      lot.title.toLowerCase().includes(query) ||
      lot.customer.name.toLowerCase().includes(query) ||
      lot.tags.some((t) => t.toLowerCase().includes(query));

    return matchesLaw && matchesStatus && matchesQuery;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (state.sortBy) {
      case 'price-desc':
        return b.nmck - a.nmck;
      case 'price-asc':
        return a.nmck - b.nmck;
      case 'title-asc':
        return a.title.localeCompare(b.title, 'ru');
      case 'id-asc':
        return a.id.localeCompare(b.id, 'ru');
      case 'status-asc':
        return a.status.localeCompare(b.status, 'ru');
      case 'law-asc':
        return a.law.localeCompare(b.law, 'ru');
      case 'deadline-asc':
      default:
        return new Date(a.deadline) - new Date(b.deadline);
    }
  });

  return sorted;
}

function updateUrlPage(page) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('page', String(page));
    url.searchParams.set('tab', state.activeSection);
    window.history.replaceState({ page, tab: state.activeSection }, '', url);
  } catch (e) {}
}

function renderPagination(totalItems) {
  const nav = document.getElementById('lots-pagination');
  nav.replaceChildren();

  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  if (totalPages <= 1) return;

  for (let p = 1; p <= totalPages; p += 1) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-btn';
    btn.textContent = String(p);
    btn.dataset.page = String(p);
    btn.setAttribute('aria-label', `Страница ${p}`);
    if (p === state.currentPage) {
      btn.setAttribute('aria-current', 'page');
    }
    nav.appendChild(btn);
  }
}

function renderLotsSection() {
  const allFiltered = getFilteredAndSortedLots();
  const totalPages = Math.max(1, Math.ceil(allFiltered.length / ITEMS_PER_PAGE));
  if (state.currentPage > totalPages) {
    state.currentPage = 1;
  }

  const startIdx = (state.currentPage - 1) * ITEMS_PER_PAGE;
  const pageItems = allFiltered.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  document.getElementById('lots-results-count').textContent = `Найдено: ${allFiltered.length} из ${state.lots.length} лотов`;

  const cardsContainer = document.getElementById('lots-cards-container');
  const tableWrapper = document.getElementById('lots-table-wrapper');
  const tableBody = document.getElementById('lots-table-body');
  const emptyState = document.getElementById('lots-empty-state');

  cardsContainer.replaceChildren();
  tableBody.replaceChildren();

  if (allFiltered.length === 0) {
    cardsContainer.hidden = true;
    tableWrapper.hidden = true;
    emptyState.hidden = false;
    document.getElementById('lots-pagination').replaceChildren();
    return;
  }

  emptyState.hidden = true;

  if (state.viewMode === 'cards') {
    cardsContainer.hidden = false;
    tableWrapper.hidden = true;
    const frag = document.createDocumentFragment();
    pageItems.forEach((lot) => frag.appendChild(renderLotCard(lot)));
    cardsContainer.appendChild(frag);
  } else {
    cardsContainer.hidden = true;
    tableWrapper.hidden = false;
    const frag = document.createDocumentFragment();
    pageItems.forEach((lot) => frag.appendChild(renderLotTableRow(lot)));
    tableBody.appendChild(frag);
  }

  renderPagination(allFiltered.length);
  updateUrlPage(state.currentPage);
}

function renderSecondarySections() {
  // Ставки
  const bidsBody = document.getElementById('bids-table-body');
  const bidsFrag = document.createDocumentFragment();
  state.bids.forEach((b) => bidsFrag.appendChild(renderBidRow(b)));
  bidsBody.replaceChildren(bidsFrag);

  // Документация
  const docsBody = document.getElementById('docs-table-body');
  const docsFrag = document.createDocumentFragment();
  state.docs.forEach((d) => docsFrag.appendChild(renderDocRow(d)));
  docsBody.replaceChildren(docsFrag);

  // Сроки
  const deadlinesContainer = document.getElementById('deadlines-cards-container');
  const deadFrag = document.createDocumentFragment();
  state.deadlines.forEach((item) => deadFrag.appendChild(renderDeadlineCard(item)));
  deadlinesContainer.replaceChildren(deadFrag);
}

// --- 5. Табы (ARIA + клавиатурные стрелки) и синхронизация с сайдбаром ---
function switchSection(sectionName) {
  state.activeSection = sectionName;

  const tabs = document.querySelectorAll('[role="tab"]');
  const panels = document.querySelectorAll('[role="tabpanel"]');
  const navItems = document.querySelectorAll('.nav-item');

  tabs.forEach((tab) => {
    const isSelected = tab.dataset.tab === sectionName;
    tab.setAttribute('aria-selected', String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
  });

  panels.forEach((panel) => {
    panel.hidden = panel.id !== `panel-${sectionName}`;
  });

  navItems.forEach((item) => {
    const isActive = item.dataset.section === sectionName;
    item.classList.toggle('active', isActive);
    if (isActive) {
      item.setAttribute('aria-current', 'page');
    } else {
      item.removeAttribute('aria-current');
    }
  });

  updateUrlPage(state.currentPage);
}

function initTabsAndNav() {
  const tabList = document.querySelector('[role="tablist"]');
  const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));

  tabList.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) {
      switchSection(tab.dataset.tab);
    }
  });

  tabList.addEventListener('keydown', (e) => {
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;

    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') nextIdx = 0;
    if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== idx) {
      e.preventDefault();
      tabs[nextIdx].focus();
      switchSection(tabs[nextIdx].dataset.tab);
    }
  });

  // Боковая панель
  const sidebar = document.getElementById('sidebar-nav');
  const burgerBtn = document.getElementById('burger-btn');
  const overlay = document.getElementById('sidebar-overlay');

  const closeMobileMenu = () => {
    sidebar.classList.remove('is-open');
    burgerBtn.setAttribute('aria-expanded', 'false');
    overlay.hidden = true;
    document.body.classList.remove('nav-open');
  };

  burgerBtn.addEventListener('click', () => {
    const willOpen = !sidebar.classList.contains('is-open');
    sidebar.classList.toggle('is-open', willOpen);
    burgerBtn.setAttribute('aria-expanded', String(willOpen));
    overlay.hidden = !willOpen;
    document.body.classList.toggle('nav-open', willOpen);
  });

  overlay.addEventListener('click', closeMobileMenu);

  sidebar.addEventListener('click', (e) => {
    const navBtn = e.target.closest('.nav-item');
    if (navBtn) {
      switchSection(navBtn.dataset.section);
      closeMobileMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('is-open')) {
      closeMobileMenu();
      burgerBtn.focus();
    }
  });
}

// --- 6. Кастомный Dropdown (клик вне, Escape, стрелки) ---
function initCustomDropdown() {
  const dropdown = document.getElementById('law-dropdown');
  const trigger = document.getElementById('law-dropdown-btn');
  const menu = document.getElementById('law-dropdown-list');
  const valueLabel = document.getElementById('law-dropdown-value');
  const options = Array.from(menu.querySelectorAll('[role="option"]'));

  const closeMenu = () => {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };

  const openMenu = () => {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const selected = options.find((o) => o.getAttribute('aria-selected') === 'true') || options[0];
    selected.focus();
  };

  const selectOption = (opt) => {
    options.forEach((o) => o.setAttribute('aria-selected', String(o === opt)));
    valueLabel.textContent = opt.textContent;
    state.selectedLaw = opt.dataset.value;
    state.currentPage = 1;
    renderLotsSection();
    closeMenu();
    trigger.focus();
  };

  trigger.addEventListener('click', () => {
    if (menu.hidden) openMenu();
    else closeMenu();
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu();
    }
  });

  menu.addEventListener('click', (e) => {
    const opt = e.target.closest('[role="option"]');
    if (opt) selectOption(opt);
  });

  menu.addEventListener('keydown', (e) => {
    const idx = options.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
      trigger.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      options[(idx + 1) % options.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      options[(idx - 1 + options.length) % options.length].focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (idx >= 0) selectOption(options[idx]);
    }
  });

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target) && !menu.hidden) {
      closeMenu();
    }
  });
}

// --- 7. Аккордеон с ARIA и клавиатурой ---
function initAccordion() {
  const accordion = document.getElementById('docs-accordion');
  accordion.addEventListener('click', (e) => {
    const btn = e.target.closest('.accordion-trigger');
    if (!btn) return;
    const isExpanded = btn.getAttribute('aria-expanded') === 'true';
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    btn.setAttribute('aria-expanded', String(!isExpanded));
    panel.hidden = isExpanded;
  });
}

// --- 8. Модальные окна с Focus Trap и блокировкой скролла ---
function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
  ).filter((el) => !el.closest('[hidden]'));
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  lastFocusedBeforeModal = document.activeElement;
  modal.hidden = false;
  document.body.classList.add('modal-open');

  const focusables = getFocusableElements(modal);
  if (focusables.length > 0) {
    focusables[0].focus();
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
  }
}

function initModals() {
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeModal(backdrop.id);
      }
    });

    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal(backdrop.id);
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusableElements(backdrop);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  });

  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
    }
  });
}

function openLotDetailModal(lotId) {
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return;
  state.selectedLotId = lotId;

  document.getElementById('detail-modal-id').textContent = `${lot.id} · ${lot.law}`;
  document.getElementById('detail-modal-title').textContent = lot.title;

  const lotBids = state.bids.filter((b) => b.lotId === lotId);
  const lotDocs = state.docs.filter((d) => d.lotId === lotId);

  const body = document.getElementById('detail-modal-body');
  body.replaceChildren(renderLotDetailContent(lot, lotBids, lotDocs));

  const bidBtn = document.getElementById('detail-place-bid-btn');
  bidBtn.disabled = lot.status !== 'active';
  bidBtn.textContent = lot.status === 'active' ? 'Подать ставку по лоту' : 'Приём заявок завершён';

  openModal('lot-detail-modal');
}

// --- 9. Форма подачи ставки / создания лота с реальной валидацией ---
function populateActiveLotsSelect(preselectLotId = '') {
  const select = document.getElementById('form-lot-select');
  select.replaceChildren();
  const activeLots = state.lots.filter((l) => l.status === 'active');

  activeLots.forEach((lot) => {
    const opt = document.createElement('option');
    opt.value = lot.id;
    opt.textContent = `${lot.id} — ${lot.title} (НМЦК: ${formatCurrency(lot.nmck)})`;
    if (lot.id === preselectLotId) opt.selected = true;
    select.appendChild(opt);
  });
}

function openFormModal(mode = 'bid', lotId = '') {
  const form = document.getElementById('tender-action-form');
  form.reset();
  clearFormErrors();

  document.getElementById('form-mode').value = mode;
  const isBid = mode === 'bid';

  document.getElementById('form-modal-title').textContent = isBid
    ? 'Подача ценового предложения по лоту'
    : 'Публикация нового тендерного лота';

  document.getElementById('field-lot-select-wrap').hidden = !isBid;
  document.getElementById('field-lot-title-wrap').hidden = isBid;
  document.getElementById('field-deadline-wrap').hidden = isBid;
  document.getElementById('label-form-amount').textContent = isBid
    ? 'Предлагаемая цена контракта (₽) *'
    : 'Начальная максимальная цена контракта — НМЦК (₽) *';

  if (isBid) {
    populateActiveLotsSelect(lotId);
  } else {
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    document.getElementById('form-deadline').value = nextWeek;
  }

  openModal('form-modal');
}

function setFieldError(inputEl, errorId, message) {
  const errorEl = document.getElementById(errorId);
  if (message) {
    inputEl.classList.add('is-invalid');
    inputEl.setAttribute('aria-invalid', 'true');
    errorEl.textContent = message;
    return false;
  }
  inputEl.classList.remove('is-invalid');
  inputEl.removeAttribute('aria-invalid');
  errorEl.textContent = '';
  return true;
}

function clearFormErrors() {
  ['form-lot-title', 'form-company', 'form-email', 'form-amount', 'form-deadline'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove('is-invalid');
      el.removeAttribute('aria-invalid');
    }
  });
  document.querySelectorAll('.field-error').forEach((el) => {
    el.textContent = '';
  });
}

function validateFormField(fieldId) {
  const mode = document.getElementById('form-mode').value;
  const el = document.getElementById(fieldId);
  if (!el) return true;
  const val = el.value.trim();

  if (fieldId === 'form-lot-title' && mode === 'lot') {
    if (val.length < 10) {
      return setFieldError(el, 'error-lot-title', 'Укажите наименование предмета закупки (минимум 10 символов).');
    }
    return setFieldError(el, 'error-lot-title', '');
  }

  if (fieldId === 'form-company') {
    if (val.length < 3) {
      return setFieldError(el, 'error-company', 'Введите полное наименование организации (от 3 символов).');
    }
    return setFieldError(el, 'error-company', '');
  }

  if (fieldId === 'form-email') {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(val)) {
      return setFieldError(el, 'error-email', 'Введите корректный адрес электронной почты (например, info@org.ru).');
    }
    return setFieldError(el, 'error-email', '');
  }

  if (fieldId === 'form-amount') {
    const num = Number(val);
    if (!val || Number.isNaN(num) || num < 1000) {
      return setFieldError(el, 'error-amount', 'Сумма должна составлять не менее 1 000 ₽.');
    }
    if (mode === 'bid') {
      const lotId = document.getElementById('form-lot-select').value;
      const targetLot = state.lots.find((l) => l.id === lotId);
      if (targetLot && num >= targetLot.nmck) {
        return setFieldError(el, 'error-amount', `Ставка должна быть ниже НМЦК (${formatCurrency(targetLot.nmck)}).`);
      }
    }
    return setFieldError(el, 'error-amount', '');
  }

  if (fieldId === 'form-deadline' && mode === 'lot') {
    if (!val) {
      return setFieldError(el, 'error-deadline', 'Укажите дату окончания приёма заявок.');
    }
    return setFieldError(el, 'error-deadline', '');
  }

  return true;
}

function initFormValidationAndSubmit() {
  const form = document.getElementById('tender-action-form');
  const watchedIds = ['form-lot-title', 'form-company', 'form-email', 'form-amount', 'form-deadline'];

  watchedIds.forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener('blur', () => validateFormField(id));
    el.addEventListener('input', () => {
      if (el.classList.contains('is-invalid')) {
        validateFormField(id);
      }
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const isValid = watchedIds.map((id) => validateFormField(id)).every(Boolean);
    if (!isValid) {
      showToast('Проверьте корректность заполнения полей формы.', 'error');
      return;
    }

    const mode = document.getElementById('form-mode').value;
    const company = document.getElementById('form-company').value.trim();
    const amount = Number(document.getElementById('form-amount').value);

    if (mode === 'bid') {
      const lotId = document.getElementById('form-lot-select').value;
      const lot = state.lots.find((l) => l.id === lotId);
      const newBid = {
        id: `СТВ-${901 + state.bids.length}`,
        lotId: lot.id,
        lotTitle: lot.title,
        bidder: { name: company, inn: '7700' + Math.floor(100000 + Math.random() * 899999) },
        amount,
        nmck: lot.nmck,
        status: 'leading',
        submittedAt: new Date().toISOString()
      };
      state.bids.unshift(newBid);
      renderSecondarySections();
      updateSummaryCounters();
      closeModal('form-modal');
      showToast(`Ставка ${formatCurrency(amount)} по ${lot.id} подписана и зарегистрирована!`, 'success');
    } else {
      const title = document.getElementById('form-lot-title').value.trim();
      const deadlineDate = document.getElementById('form-deadline').value;
      const newLot = {
        id: `ЛОТ-2026-0${state.lots.length + 1}`,
        title,
        description: `Закупочная процедура опубликована заказчиком ${company}. Приём заявок открыт в электронной форме.`,
        law: '44-ФЗ',
        status: 'active',
        priority: 'high',
        nmck: amount,
        depositPercent: 2,
        customer: { name: company, inn: '7701' + Math.floor(100000 + Math.random() * 899999), contact: 'Контрактный управляющий' },
        publishedAt: new Date().toISOString(),
        deadline: new Date(`${deadlineDate}T12:00:00Z`).toISOString(),
        tags: ['Новая закупка', '44-ФЗ']
      };
      state.lots.unshift(newLot);
      state.currentPage = 1;
      renderLotsSection();
      updateSummaryCounters();
      closeModal('form-modal');
      showToast(`Новый лот ${newLot.id} успешно опубликован в реестре!`, 'success');
    }
  });
}

// --- 10. Делегирование событий для списков, таблиц, фильтров и пагинации ---
function initDelegatedEvents() {
  // Поиск и фильтры
  document.getElementById('search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    state.currentPage = 1;
    renderLotsSection();
  });

  document.getElementById('filters-form').addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      if (e.target.checked) state.selectedStatuses.add(e.target.value);
      else state.selectedStatuses.delete(e.target.value);
      state.currentPage = 1;
      renderLotsSection();
    } else if (e.target.name === 'view-mode') {
      state.viewMode = e.target.value;
      renderLotsSection();
    }
  });

  document.getElementById('sort-select').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderLotsSection();
  });

  const resetAllFilters = () => {
    state.searchQuery = '';
    state.selectedLaw = 'all';
    state.selectedStatuses = new Set(['active', 'review', 'completed']);
    state.sortBy = 'deadline-asc';
    state.currentPage = 1;

    document.getElementById('search-input').value = '';
    document.getElementById('law-dropdown-value').textContent = 'Все процедуры';
    document.querySelectorAll('#law-dropdown-list [role="option"]').forEach((opt, idx) => {
      opt.setAttribute('aria-selected', String(idx === 0));
    });
    document.querySelectorAll('#filters-form input[type="checkbox"]').forEach((cb) => {
      cb.checked = true;
    });
    document.getElementById('sort-select').value = 'deadline-asc';
    renderLotsSection();
    showToast('Фильтры сброшены', 'info');
  };

  document.getElementById('reset-filters-btn').addEventListener('click', resetAllFilters);
  document.getElementById('empty-reset-btn').addEventListener('click', resetAllFilters);

  // Делегирование кликов по карточкам и таблице лотов
  const handleLotActionClick = (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const { action, id } = actionBtn.dataset;
    if (action === 'open-detail') {
      openLotDetailModal(id);
    } else if (action === 'open-bid') {
      openFormModal('bid', id);
    }
  };

  document.getElementById('lots-cards-container').addEventListener('click', handleLotActionClick);
  document.getElementById('lots-table-body').addEventListener('click', handleLotActionClick);

  // Сортировка по заголовкам таблицы с индикаторами
  document.querySelector('#lots-table thead').addEventListener('click', (e) => {
    const sortBtn = e.target.closest('.sort-th-btn');
    if (!sortBtn) return;
    const col = sortBtn.dataset.sortCol;
    const map = {
      id: 'id-asc',
      title: 'title-asc',
      law: 'law-asc',
      nmck: state.sortBy === 'price-desc' ? 'price-asc' : 'price-desc',
      status: 'status-asc',
      deadline: 'deadline-asc'
    };
    state.sortBy = map[col] || 'deadline-asc';

    document.querySelectorAll('.sort-th-btn').forEach((b) => {
      b.setAttribute('aria-sort', 'none');
      b.querySelector('.sort-arrow').textContent = '↕';
    });
    sortBtn.setAttribute('aria-sort', state.sortBy.endsWith('desc') ? 'descending' : 'ascending');
    sortBtn.querySelector('.sort-arrow').textContent = state.sortBy.endsWith('desc') ? '↓' : '↑';

    renderLotsSection();
  });

  // Пагинация
  document.getElementById('lots-pagination').addEventListener('click', (e) => {
    const pageBtn = e.target.closest('.page-btn');
    if (!pageBtn) return;
    state.currentPage = Number(pageBtn.dataset.page);
    renderLotsSection();
  });

  // Кнопки открытия модальных окон
  document.getElementById('open-create-lot-btn').addEventListener('click', () => openFormModal('lot'));
  document.getElementById('open-bid-modal-btn').addEventListener('click', () => openFormModal('bid'));
  document.getElementById('detail-place-bid-btn').addEventListener('click', () => {
    closeModal('lot-detail-modal');
    openFormModal('bid', state.selectedLotId);
  });
}

// --- Инициализация приложения с симуляцией Skeleton-загрузки ---
function bootstrap() {
  initThemeAndAccent();
  initTabsAndNav();
  initCustomDropdown();
  initAccordion();
  initModals();
  initFormValidationAndSubmit();
  initDelegatedEvents();

  // Читаем параметры URL при старте
  try {
    const params = new URLSearchParams(window.location.search);
    const urlPage = Number(params.get('page'));
    const urlTab = params.get('tab');
    if (urlPage > 0) state.currentPage = urlPage;
    if (urlTab && ['lots', 'bids', 'docs', 'deadlines'].includes(urlTab)) {
      switchSection(urlTab);
    }
  } catch (e) {}

  // Показываем skeleton-загрузку перед рендером данных
  const skeletonEl = document.getElementById('lots-skeleton');
  const cardsEl = document.getElementById('lots-cards-container');
  cardsEl.hidden = true;
  skeletonEl.replaceChildren(createSkeletonCards(6));

  setTimeout(() => {
    skeletonEl.replaceChildren();
    skeletonEl.hidden = true;
    renderLotsSection();
    renderSecondarySections();
    updateSummaryCounters();
  }, 450);
}

document.addEventListener('DOMContentLoaded', bootstrap);
