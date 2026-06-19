const API_BASE = 'http://localhost:8851/api';
const DAILY_FINE = 2;
const BORROW_DAYS = 14;

let appState = {
  currentTab: 'borrow',
  selectedReader: null,
  selectedBookIds: [],
  stats: null,
  readers: [],
  books: [],
  borrowRecords: [],
  categories: [],
  returnSelectedIds: [],
  simulateDate: null
};

function api(url, options = {}) {
  return fetch(API_BASE + url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  }).then(r => r.json());
}

function todayStr() {
  const d = new Date();
  return d.toISOString().split('T')[0];
}

function addDays(dateStr, days) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function daysBetween(date1, date2) {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  const diff = d2.getTime() - d1.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function formatDateCN(dateStr) {
  const d = new Date(dateStr);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

function openModal(modalId) {
  document.getElementById(modalId).style.display = 'flex';
}

function closeModal(modalId) {
  document.getElementById(modalId).style.display = 'none';
}

function showGenericModal(title, bodyHtml, footerHtml = '') {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalFooter').innerHTML = footerHtml;
  openModal('genericModal');
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function switchTab(tabName) {
  appState.currentTab = tabName;
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
  if (tabName === 'records') {
    loadRecordsReaderFilter();
    loadRecordsCategoryFilter();
    loadRecords();
  } else if (tabName === 'readers') {
    loadReadersMgr();
  } else if (tabName === 'books') {
    loadBooksCategoryFilter();
    loadBooksMgr();
  } else if (tabName === 'return') {
    loadReturnList();
  } else if (tabName === 'borrow') {
    loadAvailableBooks();
  }
}

function loadStats() {
  api('/stats').then(res => {
    if (res.success) {
      appState.stats = res.data;
      renderStats();
    }
  });
}

function renderStats() {
  const s = appState.stats;
  if (!s) return;
  document.getElementById('statsBar').innerHTML = `
    <div class="stat-card">
      <div class="stat-label">读者总数</div>
      <div class="stat-value">${s.totalReaders}</div>
      <div class="stat-extra">位注册读者</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">绘本总数</div>
      <div class="stat-value">${s.totalBooks}</div>
      <div class="stat-extra">${s.availableBooks} 本可借</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">当前借阅</div>
      <div class="stat-value">${s.activeBorrows}</div>
      <div class="stat-extra">本在借中</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">明日到期</div>
      <div class="stat-value">${s.dueTomorrowCount}</div>
      <div class="stat-extra">本需催还</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">已逾期</div>
      <div class="stat-value">${s.overdueCount}</div>
      <div class="stat-extra">本待归还</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">累计罚金</div>
      <div class="stat-value">¥${s.totalFine}</div>
      <div class="stat-extra">¥${s.dailyFine}/天</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">借阅期限</div>
      <div class="stat-value">${s.borrowDays}</div>
      <div class="stat-extra">天</div>
    </div>
  `;
}

function updateTodayDate() {
  document.getElementById('todayDate').textContent = '今天：' + formatDateCN(todayStr());
}

function loadCategories() {
  api('/books/categories').then(res => {
    if (res.success) {
      appState.categories = res.data;
      const select = document.getElementById('bookCategoryFilter');
      const options = ['<option value="">全部分类</option>'];
      res.data.forEach(cat => {
        options.push(`<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`);
      });
      select.innerHTML = options.join('');
    }
  });
}

function searchReaders() {
  const keyword = document.getElementById('readerSearch').value;
  loadReaders(keyword);
}

function loadReaders(keyword = '') {
  const url = keyword ? `/readers?keyword=${encodeURIComponent(keyword)}` : '/readers';
  api(url).then(res => {
    if (res.success) {
      appState.readers = res.data;
      renderReaderList();
    }
  });
}

function renderReaderList() {
  const listEl = document.getElementById('readerList');
  if (appState.readers.length === 0) {
    listEl.innerHTML = '<div class="empty-tip">暂无读者数据</div>';
    return;
  }
  const html = appState.readers.map(r => {
    const selected = appState.selectedReader && appState.selectedReader.id === r.id;
    const activeCount = r.activeBorrowCount || 0;
    const maxLimit = r.maxBorrowLimit || appState.stats?.maxBorrowLimit || 5;
    const countClass = activeCount >= maxLimit ? 'count-max' : (activeCount > 0 ? 'count-normal' : '');
    return `
      <div class="reader-item ${selected ? 'selected' : ''}" onclick="selectReader(${r.id})">
        <div>
          <div class="reader-name">${escapeHtml(r.name)}</div>
          <div class="reader-phone">${escapeHtml(r.phone)}</div>
        </div>
        <div class="reader-meta">
          <span class="borrow-count ${countClass}">在借 ${activeCount}/${maxLimit} 本</span>
        </div>
      </div>
    `;
  }).join('');
  listEl.innerHTML = html;
}

function selectReader(readerId) {
  const reader = appState.readers.find(r => r.id === readerId);
  if (!reader) return;
  appState.selectedReader = reader;
  document.getElementById('selectedReaderBadge').textContent = reader.name;
  document.getElementById('selectedReaderBadge').className = 'badge badge-success';
  renderReaderList();
  updateBorrowSummary();
}

function loadAvailableBooks() {
  const keyword = document.getElementById('bookSearch').value;
  const category = document.getElementById('bookCategoryFilter').value;
  const onlyAvailable = document.getElementById('onlyAvailable').checked;
  let url = '/books?';
  const params = [];
  if (keyword) params.push(`keyword=${encodeURIComponent(keyword)}`);
  if (category) params.push(`category=${encodeURIComponent(category)}`);
  if (onlyAvailable) params.push('status=available');
  url += params.join('&');
  api(url).then(res => {
    if (res.success) {
      appState.books = res.data;
      renderAvailableBooks();
      updateAvailableCount();
    }
  });
}

function renderAvailableBooks() {
  const grid = document.getElementById('availableBooksGrid');
  if (appState.books.length === 0) {
    grid.innerHTML = '<div class="empty-tip" style="grid-column:1/-1;">暂无符合条件的绘本</div>';
    return;
  }
  const html = appState.books.map(book => {
    const isSelected = appState.selectedBookIds.includes(book.id);
    const isBorrowed = book.status === 'borrowed';
    const statusTag = isBorrowed
      ? '<span class="book-status-tag borrow">借阅中</span>'
      : '<span class="book-status-tag avail">可借阅</span>';
    return `
      <div class="book-card ${isSelected ? 'selected' : ''} ${isBorrowed ? 'borrowed' : ''}"
           onclick="${isBorrowed ? '' : `toggleBookSelect(${book.id})`}">
        ${statusTag}
        <div class="chk-mark">${isSelected ? '✓' : ''}</div>
        <div class="book-cover">📖</div>
        <div class="book-title">${escapeHtml(book.title)}</div>
        <div class="book-author">${escapeHtml(book.author || '未知作者')}</div>
        <span class="book-tag">${escapeHtml(book.category || '未分类')}</span>
      </div>
    `;
  }).join('');
  grid.innerHTML = html;
}

function updateAvailableCount() {
  const count = appState.books.filter(b => b.status === 'available').length;
  const onlyAvailable = document.getElementById('onlyAvailable').checked;
  const displayCount = onlyAvailable ? appState.books.length : count;
  document.getElementById('availableCount').textContent = `${displayCount} 本可借`;
}

function toggleBookSelect(bookId) {
  const idx = appState.selectedBookIds.indexOf(bookId);
  if (idx > -1) {
    appState.selectedBookIds.splice(idx, 1);
  } else {
    appState.selectedBookIds.push(bookId);
  }
  renderAvailableBooks();
  updateBorrowSummary();
}

function removeBookFromBorrow(bookId) {
  const idx = appState.selectedBookIds.indexOf(bookId);
  if (idx > -1) {
    appState.selectedBookIds.splice(idx, 1);
    renderAvailableBooks();
    updateBorrowSummary();
  }
}

function updateBorrowSummary() {
  const summaryEl = document.getElementById('borrowSummary');
  const btn = document.getElementById('confirmBorrowBtn');
  if (!appState.selectedReader) {
    summaryEl.innerHTML = '<div class="empty-tip">请先选择读者，再从右侧勾选要借阅的绘本</div>';
    btn.disabled = true;
    btn.textContent = '📝 确认借出（已选 0 本）';
    return;
  }
  
  const reader = appState.selectedReader;
  const activeCount = reader.activeBorrowCount || 0;
  const maxLimit = reader.maxBorrowLimit || appState.stats?.maxBorrowLimit || 5;
  const canBorrow = maxLimit - activeCount;
  
  if (appState.selectedBookIds.length === 0) {
    summaryEl.innerHTML = `
      <div style="margin-bottom:10px;font-weight:600;">
        读者：${escapeHtml(reader.name)}
        <span class="borrow-count-badge ${activeCount >= maxLimit ? 'count-max' : ''}">在借 ${activeCount}/${maxLimit} 本</span>
      </div>
      <div class="borrow-limit-info">
        还可借阅：<strong>${canBorrow}</strong> 本
      </div>
      <div class="empty-tip">请从右侧勾选要借阅的绘本</div>
    `;
    btn.disabled = true;
    btn.textContent = '📝 确认借出（已选 0 本）';
    return;
  }
  const selectedBooks = appState.books.filter(b => appState.selectedBookIds.includes(b.id));
  const dueDate = addDays(todayStr(), BORROW_DAYS);
  const willBorrow = selectedBooks.length;
  const exceedsLimit = willBorrow > canBorrow;
  
  const booksHtml = selectedBooks.map(b => `
    <div class="borrow-book-item">
      <div>
        <div class="borrow-book-title">${escapeHtml(b.title)}</div>
        <div class="borrow-book-cat">${escapeHtml(b.category || '')}</div>
      </div>
      <button class="remove-book" onclick="event.stopPropagation();removeBookFromBorrow(${b.id})">×</button>
    </div>
  `).join('');
  
  summaryEl.innerHTML = `
    <div class="due-info">
      <strong>📅 最晚归还日期：${formatDateCN(dueDate)}</strong>
      <br>借阅期限 ${BORROW_DAYS} 天，逾期每日罚金 ¥${DAILY_FINE}
    </div>
    <div style="margin-bottom:8px;font-weight:600;">
      读者：${escapeHtml(reader.name)} · 已选 ${selectedBooks.length} 本
      <span class="borrow-count-badge ${activeCount >= maxLimit ? 'count-max' : ''}">在借 ${activeCount}/${maxLimit} 本</span>
    </div>
    ${exceedsLimit ? `
      <div class="limit-warning">
        ⚠️ 超出借阅上限！当前已借 ${activeCount} 本，最多还能借 ${canBorrow} 本
      </div>
    ` : ''}
    ${booksHtml}
  `;
  btn.disabled = exceedsLimit;
  btn.textContent = exceedsLimit 
    ? `⚠️ 超出借阅上限（还可借 ${canBorrow} 本）`
    : `📝 确认借出（已选 ${selectedBooks.length} 本）`;
}

function confirmBorrow() {
  if (!appState.selectedReader || appState.selectedBookIds.length === 0) {
    showToast('请选择读者和要借阅的绘本', 'warning');
    return;
  }
  const readerId = appState.selectedReader.id;
  const bookIds = [...appState.selectedBookIds];
  api('/borrow', {
    method: 'POST',
    body: JSON.stringify({ readerId, bookIds, borrowDate: todayStr() })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      appState.selectedBookIds = [];
      appState.selectedReader = null;
      document.getElementById('selectedReaderBadge').textContent = '未选择';
      document.getElementById('selectedReaderBadge').className = 'badge badge-info';
      loadStats();
      loadReaders();
      loadAvailableBooks();
      updateBorrowSummary();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function loadReturnList() {
  const keyword = document.getElementById('returnSearch').value;
  const filter = document.getElementById('returnFilter').value;
  let url = '/borrow-records?status=active';
  if (keyword) url += `&keyword=${encodeURIComponent(keyword)}`;
  if (filter) url += `&status=${filter}`;
  api(url).then(res => {
    if (res.success) {
      appState.borrowRecords = res.data;
      renderReturnTable();
      updateReturnBadges();
    }
  });
}

function renderReturnTable() {
  const tbody = document.getElementById('returnTableBody');
  if (appState.borrowRecords.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" class="empty-tip">暂无待归还的借阅记录</td></tr>';
    updateBatchReturnBtn();
    return;
  }
  const html = appState.borrowRecords.map(r => {
    const isSelected = appState.returnSelectedIds.includes(r.id);
    let rowClass = '';
    let statusClass = 'status-borrowed';
    let statusText = '借阅中';
    if (r.isOverdue) {
      rowClass = 'overdue-row';
      statusClass = 'status-overdue';
      statusText = '已逾期';
    } else if (r.isDueTomorrow) {
      rowClass = 'due-tomorrow-row';
      statusClass = 'status-due-tomorrow';
      statusText = '明日到期';
    }
    const daysClass = r.isOverdue ? '' : (r.isDueTomorrow ? 'warn' : 'normal');
    const daysDisplay = r.isOverdue
      ? `<span class="days-overdue">${r.overdueDays} 天</span>`
      : (r.isDueTomorrow
        ? `<span class="days-overdue warn">还有 1 天</span>`
        : `<span class="days-overdue normal">还有 ${r.daysUntilDue} 天</span>`);
    
    const renewCount = r.renewCount || 0;
    const maxRenew = r.maxRenewCount || appState.stats?.maxRenewCount || 2;
    const canRenew = r.canRenew !== undefined ? r.canRenew : (!r.returned && !r.isOverdue && renewCount < maxRenew);
    let renewBtn = '';
    if (r.isOverdue) {
      renewBtn = `<button class="action-btn action-renew" disabled title="已逾期，无法续借">续借(逾期)</button>`;
    } else if (renewCount >= maxRenew) {
      renewBtn = `<button class="action-btn action-renew" disabled title="已达最大续借次数">续借(${renewCount}/${maxRenew})</button>`;
    } else {
      renewBtn = `<button class="action-btn action-renew" onclick="renewSingle(${r.id})">续借(${renewCount}/${maxRenew})</button>`;
    }
    
    return `
      <tr class="${rowClass}">
        <td><input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleReturnSelect(${r.id})"></td>
        <td>${escapeHtml(r.readerName)}</td>
        <td>${escapeHtml(r.bookTitle)}</td>
        <td>${escapeHtml(r.bookCategory || '')}</td>
        <td>${r.borrowDate}</td>
        <td>${r.dueDate}</td>
        <td><span class="status-tag ${statusClass}">${statusText}</span></td>
        <td>${daysDisplay}</td>
        <td><span class="fine-amount ${r.fine === 0 ? 'zero' : ''}">¥${r.fine}</span></td>
        <td>${renewBtn}</td>
        <td><button class="action-btn action-return" onclick="returnSingle(${r.id})">归还</button></td>
      </tr>
    `;
  }).join('');
  tbody.innerHTML = html;
  updateBatchReturnBtn();
}

function updateReturnBadges() {
  const records = appState.borrowRecords;
  const pendingCount = records.length;
  const overdueCount = records.filter(r => r.isOverdue).length;
  const totalFine = records.filter(r => !r.returned).reduce((s, r) => s + r.fine, 0);
  document.getElementById('pendingReturnCount').textContent = `${pendingCount} 本待归还`;
  document.getElementById('overdueBadge').textContent = `${overdueCount} 本已逾期`;
  document.getElementById('pendingFineBadge').textContent = `累计罚金 ¥${totalFine}`;
}

function toggleReturnSelect(recordId) {
  const idx = appState.returnSelectedIds.indexOf(recordId);
  if (idx > -1) {
    appState.returnSelectedIds.splice(idx, 1);
  } else {
    appState.returnSelectedIds.push(recordId);
  }
  updateBatchReturnBtn();
}

function toggleAllReturn(checkbox) {
  if (checkbox.checked) {
    appState.returnSelectedIds = appState.borrowRecords.map(r => r.id);
  } else {
    appState.returnSelectedIds = [];
  }
  renderReturnTable();
}

function updateBatchReturnBtn() {
  const btn = document.getElementById('batchReturnBtn');
  const count = appState.returnSelectedIds.length;
  btn.disabled = count === 0;
  btn.textContent = count > 0 ? `✅ 批量归还所选 (${count})` : '✅ 批量归还所选';
  const checkAll = document.getElementById('checkAllReturn');
  if (checkAll) {
    checkAll.checked = appState.borrowRecords.length > 0
      && appState.returnSelectedIds.length === appState.borrowRecords.length;
    checkAll.indeterminate = appState.returnSelectedIds.length > 0
      && appState.returnSelectedIds.length < appState.borrowRecords.length;
  }
}

function renewSingle(recordId) {
  api('/renew', {
    method: 'POST',
    body: JSON.stringify({ recordId })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      loadStats();
      loadReturnList();
      if (appState.currentTab === 'records') loadRecords();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function returnSingle(recordId) {
  showReturnConfirmModal([recordId]);
}

function showReturnAllModal() {
  if (appState.returnSelectedIds.length === 0) {
    showToast('请先选择要归还的借阅记录', 'warning');
    return;
  }
  showReturnConfirmModal(appState.returnSelectedIds);
}

function showReturnConfirmModal(recordIds) {
  const records = appState.borrowRecords.filter(r => recordIds.includes(r.id));
  if (records.length === 0) return;
  const totalFine = records.reduce((s, r) => s + r.fine, 0);
  const itemsHtml = records.map(r => `
    <div class="reminder-item od" style="margin-bottom:8px;">
      <div class="reminder-info">
        <div class="rname">${escapeHtml(r.readerName)}</div>
        <div class="bname">《${escapeHtml(r.bookTitle)}》</div>
      </div>
      <div class="reminder-extra">
        <div class="fine">${r.fine > 0 ? '¥' + r.fine : '无罚金'}</div>
        <div class="due">${r.overdueDays > 0 ? '逾期' + r.overdueDays + '天' : '正常'}</div>
      </div>
    </div>
  `).join('');
  const bodyHtml = `
    <p style="margin-bottom:12px;color:#4a5568;">确定要归还以下 ${records.length} 本绘本吗？</p>
    <div class="reminder-list">${itemsHtml}</div>
    <div style="margin-top:14px;padding:10px;background:#f7fafc;border-radius:8px;text-align:right;">
      <span style="color:#718096;">累计罚金：</span>
      <span style="font-size:20px;font-weight:700;color:${totalFine > 0 ? '#e53e3e' : '#48bb78'};">¥${totalFine}</span>
    </div>
  `;
  const footerHtml = `
    <button class="btn btn-secondary" onclick="closeModal('genericModal')">取消</button>
    <button class="btn btn-success" onclick="doReturn([${recordIds.join(',')}])">确认归还</button>
  `;
  showGenericModal('归还确认', bodyHtml, footerHtml);
}

function doReturn(recordIds) {
  api('/return', {
    method: 'POST',
    body: JSON.stringify({ recordIds, returnDate: todayStr() })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      appState.returnSelectedIds = [];
      closeModal('genericModal');
      loadStats();
      loadReaders();
      loadReturnList();
      if (appState.currentTab === 'books') loadBooksMgr();
      if (appState.currentTab === 'borrow') loadAvailableBooks();
      if (appState.currentTab === 'readers') loadReadersMgr();
      if (appState.currentTab === 'records') loadRecords();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function loadRecordsReaderFilter() {
  api('/readers').then(res => {
    if (res.success) {
      const select = document.getElementById('recordReaderFilter');
      const currentVal = select.value;
      const options = ['<option value="">全部读者</option>'];
      res.data.forEach(r => {
        options.push(`<option value="${r.id}">${escapeHtml(r.name)}</option>`);
      });
      select.innerHTML = options.join('');
      select.value = currentVal;
    }
  });
}

function loadRecordsCategoryFilter() {
  api('/books/categories').then(res => {
    if (res.success) {
      const select = document.getElementById('recordCategoryFilter');
      const currentVal = select.value;
      const options = ['<option value="">全部分类</option>'];
      res.data.forEach(cat => {
        options.push(`<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`);
      });
      select.innerHTML = options.join('');
      select.value = currentVal;
    }
  });
}

function loadRecords() {
  const keyword = document.getElementById('recordKeyword').value;
  const readerId = document.getElementById('recordReaderFilter').value;
  const category = document.getElementById('recordCategoryFilter').value;
  const status = document.getElementById('recordStatusFilter').value;
  const checkDate = document.getElementById('simulateDate').value;
  let url = '/borrow-records?';
  const params = [];
  if (keyword) params.push(`keyword=${encodeURIComponent(keyword)}`);
  if (readerId) params.push(`readerId=${readerId}`);
  if (category) params.push(`bookCategory=${encodeURIComponent(category)}`);
  if (status) params.push(`status=${status}`);
  if (checkDate) params.push(`checkDate=${checkDate}`);
  url += params.join('&');
  api(url).then(res => {
    if (res.success) {
      appState.borrowRecords = res.data;
      renderRecordsTable();
      renderRecordsSummary(res.totalFine);
      document.getElementById('recordCountBadge').textContent = `共 ${res.data.length} 条记录`;
    }
  });
}

function renderRecordsSummary(totalFine) {
  const records = appState.borrowRecords;
  const activeCount = records.filter(r => !r.returned).length;
  const returnedCount = records.filter(r => r.returned).length;
  const overdueCount = records.filter(r => r.isOverdue).length;
  const dueTomorrowCount = records.filter(r => r.isDueTomorrow).length;
  const checkDate = document.getElementById('simulateDate').value || todayStr();
  document.getElementById('recordsSummary').innerHTML = `
    <div class="summary-item">
      <span class="summary-label">查询日期：</span>
      <span class="summary-value">${checkDate}</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">借阅中：</span>
      <span class="summary-value">${activeCount} 本</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">明日到期：</span>
      <span class="summary-value warn">${dueTomorrowCount} 本</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">已逾期：</span>
      <span class="summary-value danger">${overdueCount} 本</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">已归还：</span>
      <span class="summary-value">${returnedCount} 本</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">当前罚金合计：</span>
      <span class="summary-value danger">¥${totalFine}</span>
    </div>
  `;
}

function renderRecordsTable() {
  const tbody = document.getElementById('recordsTableBody');
  if (appState.borrowRecords.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty-tip">暂无借阅记录</td></tr>';
    return;
  }
  const html = appState.borrowRecords.map((r, idx) => {
    let rowClass = '';
    let statusClass = 'status-borrowed';
    let statusText = '借阅中';
    if (r.returned) {
      statusClass = 'status-returned';
      statusText = '已归还';
    } else if (r.isOverdue) {
      rowClass = 'overdue-row';
      statusClass = 'status-overdue';
      statusText = '已逾期';
    } else if (r.isDueTomorrow) {
      rowClass = 'due-tomorrow-row';
      statusClass = 'status-due-tomorrow';
      statusText = '明日到期';
    }
    const overdueDays = r.returned ? '-' : (r.overdueDays > 0 ? r.overdueDays + ' 天' : '-');
    const fineDisplay = r.returned
      ? (r.fineAmount ? '¥' + r.fineAmount : '-')
      : (r.fine > 0 ? '¥' + r.fine : '-');
    return `
      <tr class="${rowClass}">
        <td>${idx + 1}</td>
        <td>${escapeHtml(r.readerName)}</td>
        <td>${escapeHtml(r.bookTitle)}</td>
        <td>${escapeHtml(r.bookCategory || '')}</td>
        <td>${r.borrowDate}</td>
        <td>${r.dueDate}</td>
        <td>${r.returnDate || '-'}</td>
        <td><span class="status-tag ${statusClass}">${statusText}</span></td>
        <td>${overdueDays}</td>
        <td><span class="fine-amount ${(r.fine === 0 && !r.returned) || (r.returned && !r.fineAmount) ? 'zero' : ''}">${fineDisplay}</span></td>
      </tr>
    `;
  }).join('');
  tbody.innerHTML = html;
}

function loadReadersMgr() {
  const keyword = document.getElementById('readerMgrSearch').value;
  const url = keyword ? `/readers?keyword=${encodeURIComponent(keyword)}` : '/readers';
  api(url).then(res => {
    if (res.success) {
      const readers = res.data;
      const tbody = document.getElementById('readersTableBody');
      if (readers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-tip">暂无读者数据</td></tr>';
        return;
      }
      let loadedCount = 0;
      readers.forEach(reader => {
        api(`/reader/${reader.id}/borrow-history`).then(histRes => {
          reader.totalFine = histRes.totalFine || 0;
          loadedCount++;
          if (loadedCount === readers.length) {
            renderReadersTable(readers);
          }
        }).catch(() => {
          reader.totalFine = 0;
          loadedCount++;
          if (loadedCount === readers.length) {
            renderReadersTable(readers);
          }
        });
      });
      if (readers.length === 0) {
        renderReadersTable([]);
      }
    }
  });
}

function renderReadersTable(readers) {
  const tbody = document.getElementById('readersTableBody');
  const html = readers.map(r => {
    const activeCount = r.activeBorrowCount || 0;
    const maxLimit = r.maxBorrowLimit || appState.stats?.maxBorrowLimit || 5;
    const countClass = activeCount >= maxLimit ? 'count-max' : (activeCount > 0 ? 'count-normal' : '');
    return `
    <tr>
      <td>${r.id}</td>
      <td>${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.phone)}</td>
      <td>${escapeHtml(r.address || '-')}</td>
      <td>${r.createTime}</td>
      <td><span class="borrow-count-td ${countClass}">在借 ${activeCount} 本 / 上限 ${maxLimit} 本</span></td>
      <td><span class="fine-amount ${(r.totalFine || 0) === 0 ? 'zero' : ''}">¥${r.totalFine || 0}</span></td>
      <td>
        <button class="action-btn action-edit" onclick="editReader(${r.id})">编辑</button>
        <button class="action-btn action-history" onclick="showReaderHistory(${r.id})">借阅史</button>
        <button class="action-btn action-delete" onclick="deleteReader(${r.id})">删除</button>
      </td>
    </tr>
  `;}).join('');
  tbody.innerHTML = html;
}

function showAddReaderModal() {
  const bodyHtml = `
    <div class="form-group">
      <label>姓名 *</label>
      <input type="text" id="newReaderName" placeholder="请输入读者姓名">
    </div>
    <div class="form-group">
      <label>手机号 *</label>
      <input type="text" id="newReaderPhone" placeholder="请输入手机号">
    </div>
    <div class="form-group">
      <label>地址</label>
      <input type="text" id="newReaderAddress" placeholder="请输入地址（选填）">
    </div>
  `;
  const footerHtml = `
    <button class="btn btn-secondary" onclick="closeModal('genericModal')">取消</button>
    <button class="btn btn-primary" onclick="saveNewReader()">保存</button>
  `;
  showGenericModal('登记新读者', bodyHtml, footerHtml);
}

function saveNewReader() {
  const name = document.getElementById('newReaderName').value.trim();
  const phone = document.getElementById('newReaderPhone').value.trim();
  const address = document.getElementById('newReaderAddress').value.trim();
  if (!name || !phone) {
    showToast('姓名和手机号不能为空', 'warning');
    return;
  }
  api('/readers', {
    method: 'POST',
    body: JSON.stringify({ name, phone, address })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      closeModal('genericModal');
      loadStats();
      loadReaders();
      if (appState.currentTab === 'readers') loadReadersMgr();
      if (appState.currentTab === 'records') loadRecordsReaderFilter();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function editReader(readerId) {
  const reader = appState.readers.find(r => r.id === readerId);
  if (!reader) return;
  const bodyHtml = `
    <input type="hidden" id="editReaderId" value="${reader.id}">
    <div class="form-group">
      <label>姓名 *</label>
      <input type="text" id="editReaderName" value="${escapeHtml(reader.name)}">
    </div>
    <div class="form-group">
      <label>手机号 *</label>
      <input type="text" id="editReaderPhone" value="${escapeHtml(reader.phone)}">
    </div>
    <div class="form-group">
      <label>地址</label>
      <input type="text" id="editReaderAddress" value="${escapeHtml(reader.address || '')}">
    </div>
  `;
  const footerHtml = `
    <button class="btn btn-secondary" onclick="closeModal('genericModal')">取消</button>
    <button class="btn btn-primary" onclick="updateReader()">保存</button>
  `;
  showGenericModal('编辑读者信息', bodyHtml, footerHtml);
}

function updateReader() {
  const id = parseInt(document.getElementById('editReaderId').value);
  const name = document.getElementById('editReaderName').value.trim();
  const phone = document.getElementById('editReaderPhone').value.trim();
  const address = document.getElementById('editReaderAddress').value.trim();
  if (!name || !phone) {
    showToast('姓名和手机号不能为空', 'warning');
    return;
  }
  api(`/readers/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name, phone, address })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      closeModal('genericModal');
      loadReaders();
      if (appState.currentTab === 'readers') loadReadersMgr();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function deleteReader(readerId) {
  if (!confirm('确定要删除该读者吗？有未归还绘本的读者无法删除。')) return;
  api(`/readers/${readerId}`, { method: 'DELETE' }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      loadStats();
      loadReaders();
      if (appState.currentTab === 'readers') loadReadersMgr();
      if (appState.currentTab === 'records') loadRecordsReaderFilter();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function showReaderHistory(readerId) {
  api(`/reader/${readerId}/borrow-history`).then(res => {
    if (res.success) {
      const records = res.data;
      const readerName = records.length > 0 ? records[0].readerName : '读者';
      const itemsHtml = records.length === 0
        ? '<p style="color:#a0aec0;text-align:center;padding:20px;">暂无借阅记录</p>'
        : records.map(r => {
          let statusClass = 'status-borrowed';
          let statusText = '借阅中';
          if (r.returned) {
            statusClass = 'status-returned';
            statusText = '已归还';
          } else if (r.isOverdue) {
            statusClass = 'status-overdue';
            statusText = '已逾期';
          } else if (r.isDueTomorrow) {
            statusClass = 'status-due-tomorrow';
            statusText = '明日到期';
          }
          return `
            <div class="reminder-item ${r.isOverdue ? 'od' : 'dt'}" style="margin-bottom:8px;">
              <div class="reminder-info">
                <div class="rname">《${escapeHtml(r.bookTitle)}》</div>
                <div class="bname">借阅：${r.borrowDate} ~ ${r.dueDate}</div>
              </div>
              <div class="reminder-extra">
                <span class="status-tag ${statusClass}">${statusText}</span>
                <div class="fine" style="margin-top:4px;">${r.fine > 0 ? '罚金¥' + r.fine : ''}</div>
              </div>
            </div>
          `;
        }).join('');
      const bodyHtml = `
        <p style="margin-bottom:12px;color:#4a5568;font-weight:600;">${escapeHtml(readerName)} 的借阅历史</p>
        <div style="margin-bottom:12px;padding:8px 12px;background:#f7fafc;border-radius:6px;font-size:13px;">
          当前借阅：${res.activeCount} 本 · 累计罚金：<span class="fine-amount ${res.totalFine === 0 ? 'zero' : ''}">¥${res.totalFine}</span>
        </div>
        <div class="reminder-list">${itemsHtml}</div>
      `;
      const footerHtml = `
        <button class="btn btn-secondary" onclick="closeModal('genericModal')">关闭</button>
      `;
      showGenericModal('读者借阅历史', bodyHtml, footerHtml);
    }
  });
}

function loadBooksCategoryFilter() {
  api('/books/categories').then(res => {
    if (res.success) {
      const select = document.getElementById('bookMgrCategoryFilter');
      const currentVal = select.value;
      const options = ['<option value="">全部分类</option>'];
      res.data.forEach(cat => {
        options.push(`<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`);
      });
      select.innerHTML = options.join('');
      select.value = currentVal;
    }
  });
}

function loadBooksMgr() {
  const keyword = document.getElementById('bookMgrSearch').value;
  const category = document.getElementById('bookMgrCategoryFilter').value;
  const status = document.getElementById('bookMgrStatusFilter').value;
  let url = '/books?';
  const params = [];
  if (keyword) params.push(`keyword=${encodeURIComponent(keyword)}`);
  if (category) params.push(`category=${encodeURIComponent(category)}`);
  if (status) params.push(`status=${status}`);
  url += params.join('&');
  api(url).then(res => {
    if (res.success) {
      appState.books = res.data;
      renderBooksTable();
    }
  });
}

function renderBooksTable() {
  const tbody = document.getElementById('booksTableBody');
  if (appState.books.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-tip">暂无绘本数据</td></tr>';
    return;
  }
  const html = appState.books.map(b => {
    const statusTag = b.status === 'available'
      ? '<span class="status-tag status-returned">可借阅</span>'
      : '<span class="status-tag status-overdue">借阅中</span>';
    return `
      <tr>
        <td>${b.id}</td>
        <td>${escapeHtml(b.title)}</td>
        <td>${escapeHtml(b.author || '-')}</td>
        <td>${escapeHtml(b.isbn || '-')}</td>
        <td>${escapeHtml(b.category || '-')}</td>
        <td>${statusTag}</td>
        <td>
          <button class="action-btn action-edit" onclick="editBook(${b.id})">编辑</button>
          <button class="action-btn action-delete" onclick="deleteBook(${b.id})">删除</button>
        </td>
      </tr>
    `;
  }).join('');
  tbody.innerHTML = html;
}

function showAddBookModal() {
  const bodyHtml = `
    <div class="form-group">
      <label>绘本名称 *</label>
      <input type="text" id="newBookTitle" placeholder="请输入绘本名称">
    </div>
    <div class="form-group">
      <label>作者</label>
      <input type="text" id="newBookAuthor" placeholder="请输入作者">
    </div>
    <div class="form-group">
      <label>ISBN</label>
      <input type="text" id="newBookIsbn" placeholder="请输入ISBN">
    </div>
    <div class="form-group">
      <label>分类</label>
      <input type="text" id="newBookCategory" placeholder="如：亲情故事、认知启蒙">
    </div>
  `;
  const footerHtml = `
    <button class="btn btn-secondary" onclick="closeModal('genericModal')">取消</button>
    <button class="btn btn-primary" onclick="saveNewBook()">保存</button>
  `;
  showGenericModal('添加绘本', bodyHtml, footerHtml);
}

function saveNewBook() {
  const title = document.getElementById('newBookTitle').value.trim();
  const author = document.getElementById('newBookAuthor').value.trim();
  const isbn = document.getElementById('newBookIsbn').value.trim();
  const category = document.getElementById('newBookCategory').value.trim();
  if (!title) {
    showToast('绘本名称不能为空', 'warning');
    return;
  }
  api('/books', {
    method: 'POST',
    body: JSON.stringify({ title, author, isbn, category })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      closeModal('genericModal');
      loadStats();
      loadCategories();
      if (appState.currentTab === 'books') {
        loadBooksCategoryFilter();
        loadBooksMgr();
      }
      if (appState.currentTab === 'borrow') {
        loadAvailableBooks();
      }
      if (appState.currentTab === 'records') {
        loadRecordsCategoryFilter();
      }
    } else {
      showToast(res.message, 'error');
    }
  });
}

function editBook(bookId) {
  const book = appState.books.find(b => b.id === bookId);
  if (!book) return;
  const bodyHtml = `
    <input type="hidden" id="editBookId" value="${book.id}">
    <div class="form-group">
      <label>绘本名称 *</label>
      <input type="text" id="editBookTitle" value="${escapeHtml(book.title)}">
    </div>
    <div class="form-group">
      <label>作者</label>
      <input type="text" id="editBookAuthor" value="${escapeHtml(book.author || '')}">
    </div>
    <div class="form-group">
      <label>ISBN</label>
      <input type="text" id="editBookIsbn" value="${escapeHtml(book.isbn || '')}">
    </div>
    <div class="form-group">
      <label>分类</label>
      <input type="text" id="editBookCategory" value="${escapeHtml(book.category || '')}">
    </div>
  `;
  const footerHtml = `
    <button class="btn btn-secondary" onclick="closeModal('genericModal')">取消</button>
    <button class="btn btn-primary" onclick="updateBook()">保存</button>
  `;
  showGenericModal('编辑绘本', bodyHtml, footerHtml);
}

function updateBook() {
  const id = parseInt(document.getElementById('editBookId').value);
  const title = document.getElementById('editBookTitle').value.trim();
  const author = document.getElementById('editBookAuthor').value.trim();
  const isbn = document.getElementById('editBookIsbn').value.trim();
  const category = document.getElementById('editBookCategory').value.trim();
  if (!title) {
    showToast('绘本名称不能为空', 'warning');
    return;
  }
  api(`/books/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ title, author, isbn, category })
  }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      closeModal('genericModal');
      loadCategories();
      if (appState.currentTab === 'books') {
        loadBooksCategoryFilter();
        loadBooksMgr();
      }
      if (appState.currentTab === 'borrow') {
        loadAvailableBooks();
      }
    } else {
      showToast(res.message, 'error');
    }
  });
}

function deleteBook(bookId) {
  if (!confirm('确定要删除该绘本吗？借阅中的绘本无法删除。')) return;
  api(`/books/${bookId}`, { method: 'DELETE' }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      loadStats();
      loadCategories();
      if (appState.currentTab === 'books') {
        loadBooksCategoryFilter();
        loadBooksMgr();
      }
      if (appState.currentTab === 'borrow') {
        loadAvailableBooks();
      }
    } else {
      showToast(res.message, 'error');
    }
  });
}

function simulateTimeTravel(days) {
  api('/simulate', {
    method: 'POST',
    body: JSON.stringify({ type: 'time-travel', days })
  }).then(res => {
    if (res.success) {
      renderTimeTravelResult(res.data);
    } else {
      showToast(res.message, 'error');
    }
  });
}

function renderTimeTravelResult(data) {
  const el = document.getElementById('timeTravelResult');
  el.innerHTML = `
    <div class="result-card">
      <div class="result-card-header">
        <span class="result-date">📅 模拟日期：${data.simDate}</span>
        <span style="font-size:12px;color:#718096;">今天：${todayStr()}</span>
      </div>
      <div class="result-stats">
        <div class="result-stat">
          <div class="lbl">在借数量</div>
          <div class="val">${data.activeCount}</div>
        </div>
        <div class="result-stat">
          <div class="lbl">明日到期</div>
          <div class="val orange">${data.dueTomorrowCount}</div>
        </div>
        <div class="result-stat">
          <div class="lbl">逾期数量</div>
          <div class="val red">${data.overdueCount}</div>
        </div>
        <div class="result-stat">
          <div class="lbl">累计罚金</div>
          <div class="val red">¥${data.totalFine}</div>
        </div>
      </div>
      ${data.overdueList.length > 0 ? `
        <h4 style="margin-bottom:8px;font-size:13px;color:#2d3748;">📋 逾期明细</h4>
        <div class="result-details">
          ${data.overdueList.map(item => `
            <div class="result-detail-item">
              <span>${escapeHtml(item.reader)} - 《${escapeHtml(item.book)}》</span>
              <span>逾期 ${item.overdueDays} 天，罚金 ¥${item.fine}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
      ${data.dueTomorrowList.length > 0 ? `
        <h4 style="margin:12px 0 8px;font-size:13px;color:#2d3748;">⏰ 明日到期</h4>
        <div class="result-details">
          ${data.dueTomorrowList.map(item => `
            <div class="result-detail-item">
              <span>${escapeHtml(item.reader)} - 《${escapeHtml(item.book)}》</span>
              <span>到期日：${item.dueDate}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function runAllScenarios() {
  const scenarios = [
    { description: '今天', daysOffset: 0 },
    { description: '3天后（临近到期）', daysOffset: 3 },
    { description: '7天后（部分逾期）', daysOffset: 7 },
    { description: '14天后（严重逾期）', daysOffset: 14 },
    { description: '30天后（全逾期）', daysOffset: 30 }
  ];
  api('/simulate', {
    method: 'POST',
    body: JSON.stringify({ type: 'scenarios', scenarios })
  }).then(res => {
    if (res.success) {
      renderScenariosResult(res.data);
    } else {
      showToast(res.message, 'error');
    }
  });
}

function renderScenariosResult(results) {
  const el = document.getElementById('scenariosResult');
  const html = results.map(r => `
    <div class="result-card">
      <div class="result-card-header">
        <span class="result-scenario">🎬 ${r.scenario}</span>
        <span class="result-date">${r.simDate}</span>
      </div>
      <div class="result-stats">
        <div class="result-stat">
          <div class="lbl">在借</div>
          <div class="val">${r.activeCount}</div>
        </div>
        <div class="result-stat">
          <div class="lbl">明日到期</div>
          <div class="val orange">${r.dueTomorrowCount}</div>
        </div>
        <div class="result-stat">
          <div class="lbl">逾期</div>
          <div class="val red">${r.overdueCount}</div>
        </div>
        <div class="result-stat">
          <div class="lbl">罚金</div>
          <div class="val red">¥${r.totalFine}</div>
        </div>
      </div>
      ${r.details.length > 0 ? `
        <div class="result-details">
          ${r.details.map(d => `
            <div class="result-detail-item">
              <span>${escapeHtml(d.reader)} - 《${escapeHtml(d.book)}》</span>
              <span>${d.status}，罚金 ¥${d.fine}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `).join('');
  el.innerHTML = html;
}

function checkReminders() {
  api('/reminders').then(res => {
    if (res.success && (res.data.dueTomorrow.length > 0 || res.data.overdue.length > 0)) {
      showReminderModal(res.data);
    }
  });
}

function showReminderModal(data) {
  const hasDueTomorrow = data.dueTomorrow.length > 0;
  const hasOverdue = data.overdue.length > 0;
  let title = '到期催还提醒';
  if (hasOverdue && hasDueTomorrow) {
    title = `⚠️ ${data.overdueCount} 本逾期 + ${data.dueTomorrowCount} 本明日到期`;
  } else if (hasOverdue) {
    title = `⚠️ ${data.overdueCount} 本已逾期，请及时催还`;
  } else if (hasDueTomorrow) {
    title = `⏰ ${data.dueTomorrowCount} 本明日到期`;
  }
  document.getElementById('reminderTitle').textContent = title;
  let bodyHtml = '';
  if (hasOverdue) {
    bodyHtml += `
      <div class="reminder-section">
        <div class="reminder-section-title od">🔴 已逾期（${data.overdue.length}本，累计罚金 ¥${data.totalOverdueFine}）</div>
        <div class="reminder-list">
          ${data.overdue.map(r => `
            <div class="reminder-item od">
              <div class="reminder-info">
                <div class="rname">${escapeHtml(r.readerName)}</div>
                <div class="bname">《${escapeHtml(r.bookTitle)}》</div>
              </div>
              <div class="reminder-extra">
                <div class="fine">¥${r.fine}</div>
                <div class="due">逾期 ${r.overdueDays} 天</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }
  if (hasDueTomorrow) {
    bodyHtml += `
      <div class="reminder-section">
        <div class="reminder-section-title dt">🟡 明日到期（${data.dueTomorrow.length}本）</div>
        <div class="reminder-list">
          ${data.dueTomorrow.map(r => `
            <div class="reminder-item dt">
              <div class="reminder-info">
                <div class="rname">${escapeHtml(r.readerName)}</div>
                <div class="bname">《${escapeHtml(r.bookTitle)}》</div>
              </div>
              <div class="reminder-extra">
                <div class="due">明天到期</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }
  document.getElementById('reminderBody').innerHTML = bodyHtml;
  openModal('reminderModal');
}

function resetData() {
  if (!confirm('确定要重置所有数据吗？将清空所有记录并重新生成模拟数据。')) return;
  api('/reset-data', { method: 'POST' }).then(res => {
    if (res.success) {
      showToast(res.message, 'success');
      appState.selectedReader = null;
      appState.selectedBookIds = [];
      appState.returnSelectedIds = [];
      appState.currentTab = 'borrow';
      document.getElementById('selectedReaderBadge').textContent = '未选择';
      document.getElementById('selectedReaderBadge').className = 'badge badge-info';
      document.querySelectorAll('.tab-btn')[0].click();
      loadStats();
      loadReaders();
      loadCategories();
      loadAvailableBooks();
      updateBorrowSummary();
    } else {
      showToast(res.message, 'error');
    }
  });
}

function init() {
  updateTodayDate();
  loadStats();
  loadReaders();
  loadCategories();
  loadAvailableBooks();
  setTimeout(checkReminders, 500);
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

document.addEventListener('DOMContentLoaded', init);
