// Чистые функции рендеринга DOM-элементов (строго без innerHTML)

const STATUS_LABELS = {
  active: 'Приём заявок',
  review: 'Работа комиссии',
  completed: 'Завершён'
};

const BID_STATUS_LABELS = {
  leading: 'Лидирует',
  accepted: 'Допущена',
  winner: 'Победитель'
};

const DEADLINE_STATUS_LABELS = {
  urgent: 'Срочно (< 72 ч)',
  upcoming: 'Скоро',
  planned: 'По графику',
  completed: 'Выполнено'
};

export function formatCurrency(amount) {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0
  }).format(amount);
}

export function formatDateTime(isoString) {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function createEl(tag, options = {}) {
  const el = document.createElement(tag);
  if (options.className) el.className = options.className;
  if (options.text !== undefined) el.textContent = options.text;
  if (options.attrs) {
    Object.entries(options.attrs).forEach(([key, val]) => {
      el.setAttribute(key, String(val));
    });
  }
  return el;
}

export function createSkeletonCards(count = 6) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    fragment.appendChild(createEl('div', { className: 'skeleton-card' }));
  }
  return fragment;
}

export function renderLotCard(lot) {
  const article = createEl('article', {
    className: 'lot-card',
    attrs: { role: 'listitem', 'data-lot-id': lot.id }
  });

  // Header
  const header = createEl('header', { className: 'card-header' });
  const topRow = createEl('div', { className: 'card-top-row' });

  const idWrap = createEl('div', { className: 'card-top-row' });
  const priorityDot = createEl('span', {
    className: `priority-dot priority-${lot.priority}`,
    attrs: { title: `Приоритет: ${lot.priority}`, 'aria-label': `Приоритет: ${lot.priority}` }
  });
  const idTag = createEl('span', { className: 'lot-id-tag', text: `${lot.id} · ${lot.law}` });
  idWrap.append(priorityDot, idTag);

  const badge = createEl('span', {
    className: `badge badge-${lot.status}`,
    text: STATUS_LABELS[lot.status] || lot.status
  });

  topRow.append(idWrap, badge);

  const title = createEl('h3', { className: 'card-title', text: lot.title });
  header.append(topRow, title);

  // Description
  const desc = createEl('p', { className: 'card-desc', text: lot.description });

  // Metrics
  const dl = createEl('dl', { className: 'card-metrics' });

  const m1 = createEl('div', { className: 'metric-item' });
  m1.append(
    createEl('dt', { text: 'НМЦК' }),
    createEl('dd', { text: formatCurrency(lot.nmck) })
  );

  const m2 = createEl('div', { className: 'metric-item' });
  const ddDate = createEl('dd');
  const timeEl = createEl('time', {
    text: formatDateTime(lot.deadline),
    attrs: { datetime: lot.deadline }
  });
  ddDate.appendChild(timeEl);
  m2.append(createEl('dt', { text: 'Подача до' }), ddDate);

  dl.append(m1, m2);

  // Meta
  const meta = createEl('div', { className: 'card-meta' });
  const customerLine = createEl('span', { text: `Заказчик: ${lot.customer.name}` });

  const tagsList = createEl('div', { className: 'tags-list' });
  lot.tags.forEach((tagText) => {
    tagsList.appendChild(createEl('span', { className: 'tag-pill', text: tagText }));
  });
  meta.append(customerLine, tagsList);

  // Actions
  const actions = createEl('div', { className: 'card-actions' });
  const detailBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    text: 'Подробнее',
    attrs: { type: 'button', 'data-action': 'open-detail', 'data-id': lot.id }
  });

  const bidBtn = createEl('button', {
    className: 'btn btn-primary btn-sm',
    text: lot.status === 'active' ? 'Подать ставку' : 'Приём закрыт',
    attrs: {
      type: 'button',
      'data-action': 'open-bid',
      'data-id': lot.id,
      ...(lot.status !== 'active' ? { disabled: 'true' } : {})
    }
  });

  actions.append(detailBtn, bidBtn);
  article.append(header, desc, dl, meta, actions);
  return article;
}

export function renderLotTableRow(lot) {
  const tr = createEl('tr', { attrs: { 'data-lot-id': lot.id } });

  const tdId = createEl('td', {
    className: 'sticky-col',
    text: lot.id,
    attrs: { 'data-label': '№ Лота' }
  });

  const tdTitle = createEl('td', {
    text: lot.title,
    attrs: { 'data-label': 'Предмет закупки' }
  });

  const tdLaw = createEl('td', {
    text: lot.law,
    attrs: { 'data-label': 'Регламент' }
  });

  const tdNmck = createEl('td', {
    text: formatCurrency(lot.nmck),
    attrs: { 'data-label': 'НМЦК (₽)' }
  });

  const tdStatus = createEl('td', { attrs: { 'data-label': 'Статус' } });
  tdStatus.appendChild(
    createEl('span', {
      className: `badge badge-${lot.status}`,
      text: STATUS_LABELS[lot.status] || lot.status
    })
  );

  const tdDeadline = createEl('td', { attrs: { 'data-label': 'Окончание подачи' } });
  tdDeadline.appendChild(
    createEl('time', {
      text: formatDateTime(lot.deadline),
      attrs: { datetime: lot.deadline }
    })
  );

  const tdAction = createEl('td', { attrs: { 'data-label': 'Действие' } });
  const btn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    text: 'Открыть',
    attrs: { type: 'button', 'data-action': 'open-detail', 'data-id': lot.id }
  });
  tdAction.appendChild(btn);

  tr.append(tdId, tdTitle, tdLaw, tdNmck, tdStatus, tdDeadline, tdAction);
  return tr;
}

export function renderBidRow(bid) {
  const tr = createEl('tr');
  const discount = (((bid.nmck - bid.amount) / bid.nmck) * 100).toFixed(1);

  tr.append(
    createEl('td', { className: 'sticky-col', text: bid.id, attrs: { 'data-label': 'ID Ставки' } }),
    createEl('td', { text: `${bid.lotId} — ${bid.lotTitle}`, attrs: { 'data-label': 'Лот' } }),
    createEl('td', { text: `${bid.bidder.name} (ИНН ${bid.bidder.inn})`, attrs: { 'data-label': 'Участник' } }),
    createEl('td', { text: formatCurrency(bid.amount), attrs: { 'data-label': 'Предложенная цена' } }),
    createEl('td', { text: `−${discount}%`, attrs: { 'data-label': 'Снижение от НМЦК' } })
  );

  const tdStatus = createEl('td', { attrs: { 'data-label': 'Статус заявки' } });
  const badgeType = bid.status === 'winner' || bid.status === 'leading' ? 'active' : 'review';
  tdStatus.appendChild(
    createEl('span', {
      className: `badge badge-${badgeType}`,
      text: BID_STATUS_LABELS[bid.status] || bid.status
    })
  );

  const tdTime = createEl('td', { attrs: { 'data-label': 'Дата подачи' } });
  tdTime.appendChild(
    createEl('time', {
      text: formatDateTime(bid.submittedAt),
      attrs: { datetime: bid.submittedAt }
    })
  );

  tr.append(tdStatus, tdTime);
  return tr;
}

export function renderDocRow(doc) {
  const tr = createEl('tr');
  tr.append(
    createEl('td', { className: 'sticky-col', text: doc.id, attrs: { 'data-label': 'Код документа' } }),
    createEl('td', { text: doc.title, attrs: { 'data-label': 'Наименование' } }),
    createEl('td', { text: doc.lotId, attrs: { 'data-label': 'Лот' } }),
    createEl('td', { text: `${doc.docType} (${doc.format})`, attrs: { 'data-label': 'Тип и формат' } })
  );

  const tdSign = createEl('td', { attrs: { 'data-label': 'Статус ЭЦП' } });
  tdSign.appendChild(
    createEl('span', {
      className: 'badge badge-active',
      text: `Подписано УКЭП (${doc.signedBy})`
    })
  );

  const tdDate = createEl('td', { attrs: { 'data-label': 'Дата публикации' } });
  tdDate.appendChild(
    createEl('time', {
      text: formatDateTime(doc.publishedAt),
      attrs: { datetime: doc.publishedAt }
    })
  );

  tr.append(tdSign, tdDate);
  return tr;
}

export function renderDeadlineCard(item) {
  const article = createEl('article', {
    className: 'lot-card',
    attrs: { role: 'listitem' }
  });

  const header = createEl('header', { className: 'card-header' });
  const topRow = createEl('div', { className: 'card-top-row' });
  topRow.appendChild(createEl('span', { className: 'lot-id-tag', text: `${item.id} · ${item.lotId}` }));

  const badgeClass = item.status === 'urgent' ? 'review' : item.status === 'completed' ? 'completed' : 'active';
  topRow.appendChild(
    createEl('span', {
      className: `badge badge-${badgeClass}`,
      text: DEADLINE_STATUS_LABELS[item.status] || item.status
    })
  );

  const title = createEl('h3', { className: 'card-title', text: item.title });
  header.append(topRow, title);

  const desc = createEl('p', { className: 'card-desc', text: item.notes });

  const dl = createEl('dl', { className: 'card-metrics' });
  const m1 = createEl('div', { className: 'metric-item' });
  m1.append(createEl('dt', { text: 'Этап процедуры' }), createEl('dd', { text: item.stage }));

  const m2 = createEl('div', { className: 'metric-item' });
  const ddTime = createEl('dd');
  ddTime.appendChild(
    createEl('time', {
      text: formatDateTime(item.dueDate),
      attrs: { datetime: item.dueDate }
    })
  );
  m2.append(createEl('dt', { text: 'Контрольный срок' }), ddTime);
  dl.append(m1, m2);

  const meta = createEl('div', { className: 'card-meta' });
  meta.appendChild(createEl('span', { text: `Ответственный: ${item.responsible}` }));

  article.append(header, desc, dl, meta);
  return article;
}

export function renderLotDetailContent(lot, lotBids, lotDocs) {
  const fragment = document.createDocumentFragment();

  const desc = createEl('p', { text: lot.description });
  fragment.appendChild(desc);

  const dl = createEl('dl', { className: 'card-metrics' });
  const fields = [
    ['Регламент', lot.law],
    ['Статус процедуры', STATUS_LABELS[lot.status] || lot.status],
    ['Начальная цена (НМЦК)', formatCurrency(lot.nmck)],
    ['Обеспечение заявки', `${lot.depositPercent}%`],
    ['Заказчик', `${lot.customer.name} (ИНН ${lot.customer.inn})`],
    ['Контактное лицо', lot.customer.contact],
    ['Дата публикации', formatDateTime(lot.publishedAt)],
    ['Окончание подачи', formatDateTime(lot.deadline)]
  ];

  fields.forEach(([label, val]) => {
    const item = createEl('div', { className: 'metric-item' });
    item.append(createEl('dt', { text: label }), createEl('dd', { text: val }));
    dl.appendChild(item);
  });
  fragment.appendChild(dl);

  const bidsHeading = createEl('h3', { className: 'faq-title', text: `Поданные ставки (${lotBids.length})` });
  fragment.appendChild(bidsHeading);

  if (lotBids.length === 0) {
    fragment.appendChild(createEl('p', { text: 'По данному лоту ещё не подано ни одной ставки. Вы можете стать первым участником.' }));
  } else {
    const ul = createEl('ul', { className: 'nav-list' });
    lotBids.forEach((b) => {
      ul.appendChild(
        createEl('li', {
          className: 'tag-pill',
          text: `${b.bidder.name}: ${formatCurrency(b.amount)} (${formatDateTime(b.submittedAt)})`
        })
      );
    });
    fragment.appendChild(ul);
  }

  const docsHeading = createEl('h3', { className: 'faq-title', text: `Документация по лоту (${lotDocs.length})` });
  fragment.appendChild(docsHeading);

  if (lotDocs.length === 0) {
    fragment.appendChild(createEl('p', { text: 'Пакет документов формируется заказчиком.' }));
  } else {
    const docList = createEl('ul', { className: 'nav-list' });
    lotDocs.forEach((d) => {
      docList.appendChild(createEl('li', { className: 'tag-pill', text: `${d.id}: ${d.title} — ${d.format}` }));
    });
    fragment.appendChild(docList);
  }

  return fragment;
}
