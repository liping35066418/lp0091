const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');

const BACKEND_PORT = 8851;
const FRONTEND_PORT = 3851;
const DAILY_FINE = 2;
const BORROW_DAYS = 14;
const MAX_BORROW_LIMIT = 5;
const MAX_RENEW_COUNT = 2;
const DATA_FILE = path.join(__dirname, 'data.json');

let db = {
  readers: [],
  books: [],
  borrowRecords: []
};

let idCounters = {
  reader: 1,
  book: 1,
  borrow: 1
};

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      db = parsed.db || db;
      idCounters = parsed.idCounters || idCounters;
    }
  } catch (e) {
    console.log('加载数据文件失败，使用空数据:', e.message);
  }
}

function saveData() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ db, idCounters }, null, 2), 'utf8');
  } catch (e) {
    console.log('保存数据失败:', e.message);
  }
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

function calcFine(record, checkDate = null) {
  const today = checkDate || todayStr();
  const dueDate = record.dueDate;
  if (today <= dueDate) return 0;
  const overdueDays = daysBetween(dueDate, today);
  return overdueDays * DAILY_FINE;
}

function getActiveBorrowCount(readerId) {
  return db.borrowRecords.filter(r => r.readerId === readerId && !r.returned).length;
}

function enrichRecord(record, checkDate = null) {
  const today = checkDate || todayStr();
  const book = db.books.find(b => b.id === record.bookId);
  const reader = db.readers.find(r => r.id === record.readerId);
  const fine = record.returned ? 0 : calcFine(record, today);
  const overdueDays = today > record.dueDate && !record.returned ? daysBetween(record.dueDate, today) : 0;
  const daysUntilDue = !record.returned ? daysBetween(today, record.dueDate) : null;
  const renewCount = record.renewCount || 0;
  const canRenew = !record.returned && today <= record.dueDate && renewCount < MAX_RENEW_COUNT;
  return {
    ...record,
    bookTitle: book ? book.title : '未知绘本',
    bookCategory: book ? book.category : '',
    bookIsbn: book ? book.isbn : '',
    readerName: reader ? reader.name : '未知读者',
    readerPhone: reader ? reader.phone : '',
    fine,
    overdueDays,
    daysUntilDue,
    isOverdue: !record.returned && today > record.dueDate,
    isDueTomorrow: !record.returned && daysUntilDue === 1,
    status: record.returned ? '已归还' : (today > record.dueDate ? '已逾期' : '借阅中'),
    renewCount,
    canRenew,
    maxRenewCount: MAX_RENEW_COUNT
  };
}

function seedMockData() {
  const today = todayStr();

  if (db.readers.length === 0) {
    const mockReaders = [
      { name: '小明妈妈', phone: '13800138001', address: '阳光小区1栋' },
      { name: '小红爸爸', phone: '13800138002', address: '幸福花园2栋' },
      { name: '小华奶奶', phone: '13800138003', address: '和平路3号' },
      { name: '小丽妈妈', phone: '13800138004', address: '建设街4号' },
      { name: '小强爸爸', phone: '13800138005', address: '人民路5号' }
    ];
    mockReaders.forEach(r => {
      db.readers.push({ id: idCounters.reader++, ...r, createTime: today });
    });
  }

  if (db.books.length === 0) {
    const mockBooks = [
      { title: '猜猜我有多爱你', isbn: '9787543321724', category: '情感教育', author: '山姆·麦克布雷尼' },
      { title: '好饿的毛毛虫', isbn: '9787533268251', category: '认知启蒙', author: '艾瑞·卡尔' },
      { title: '爷爷一定有办法', isbn: '9787532464609', category: '亲情故事', author: '菲比·吉尔曼' },
      { title: '大卫，不可以', isbn: '9787543464649', category: '行为习惯', author: '大卫·香农' },
      { title: '我爸爸', isbn: '9787543462304', category: '亲情故事', author: '安东尼·布朗' },
      { title: '我妈妈', isbn: '9787543462311', category: '亲情故事', author: '安东尼·布朗' },
      { title: '母鸡萝丝去散步', isbn: '9787532478507', category: '趣味故事', author: '佩特·哈群斯' },
      { title: '鳄鱼怕怕牙医怕怕', isbn: '9787532463435', category: '行为习惯', author: '五味太郎' },
      { title: '蚯蚓的日记', isbn: '9787543212305', category: '科普启蒙', author: '哈利·布里斯' },
      { title: '团圆', isbn: '9787532478613', category: '情感教育', author: '余丽琼' },
      { title: '爸爸，我要月亮', isbn: '9787543326032', category: '亲情故事', author: '艾瑞·卡尔' },
      { title: '一寸虫', isbn: '9787533262303', category: '智慧故事', author: '李欧·李奥尼' }
    ];
    mockBooks.forEach(b => {
      db.books.push({ id: idCounters.book++, ...b, status: 'available', createTime: today });
    });
  }

  if (db.borrowRecords.length === 0) {
    const records = [
      { readerId: 1, bookIds: [1, 2], borrowDate: addDays(today, -20), backDate: null },
      { readerId: 2, bookIds: [3], borrowDate: addDays(today, -10), backDate: null },
      { readerId: 3, bookIds: [5, 6, 7], borrowDate: addDays(today, -30), backDate: addDays(today, -5) },
      { readerId: 4, bookIds: [4], borrowDate: addDays(today, -13), backDate: null },
      { readerId: 1, bookIds: [8], borrowDate: addDays(today, -5), backDate: null },
      { readerId: 5, bookIds: [9, 10], borrowDate: addDays(today, -15), backDate: null }
    ];
    records.forEach(r => {
      r.bookIds.forEach(bookId => {
        const dueDate = addDays(r.borrowDate, BORROW_DAYS);
        const returned = r.backDate !== null;
        const record = {
          id: idCounters.borrow++,
          readerId: r.readerId,
          bookId,
          borrowDate: r.borrowDate,
          dueDate,
          returnDate: r.backDate,
          returned,
          renewCount: 0
        };
        db.borrowRecords.push(record);
        const book = db.books.find(b => b.id === bookId);
        if (book && !returned) book.status = 'borrowed';
      });
    });
  }
  saveData();
}

const backend = express();
backend.use(cors());
backend.use(bodyParser.json());
backend.use(bodyParser.urlencoded({ extended: true }));

backend.get('/api/health', (req, res) => {
  res.json({ success: true, message: '绘本馆借阅系统后端运行正常', date: todayStr() });
});

backend.get('/api/stats', (req, res) => {
  const today = todayStr();
  const activeBorrows = db.borrowRecords.filter(r => !r.returned);
  const overdueCount = activeBorrows.filter(r => today > r.dueDate).length;
  const dueTomorrowCount = activeBorrows.filter(r => daysBetween(today, r.dueDate) === 1).length;
  const totalFine = activeBorrows.reduce((sum, r) => sum + calcFine(r, today), 0);
  res.json({
    success: true,
    data: {
      totalReaders: db.readers.length,
      totalBooks: db.books.length,
      availableBooks: db.books.filter(b => b.status === 'available').length,
      activeBorrows: activeBorrows.length,
      overdueCount,
      dueTomorrowCount,
      totalFine,
      dailyFine: DAILY_FINE,
      borrowDays: BORROW_DAYS,
      maxBorrowLimit: MAX_BORROW_LIMIT,
      maxRenewCount: MAX_RENEW_COUNT
    }
  });
});

backend.get('/api/readers', (req, res) => {
  const { keyword } = req.query;
  let list = [...db.readers];
  if (keyword) {
    const kw = keyword.toLowerCase();
    list = list.filter(r => r.name.toLowerCase().includes(kw) || r.phone.includes(kw));
  }
  const enriched = list.map(r => ({
    ...r,
    activeBorrowCount: getActiveBorrowCount(r.id),
    maxBorrowLimit: MAX_BORROW_LIMIT,
    canBorrowCount: MAX_BORROW_LIMIT - getActiveBorrowCount(r.id)
  }));
  res.json({ success: true, data: enriched });
});

backend.post('/api/readers', (req, res) => {
  const { name, phone, address } = req.body;
  if (!name || !phone) {
    return res.json({ success: false, message: '姓名和手机号不能为空' });
  }
  const exists = db.readers.find(r => r.phone === phone);
  if (exists) {
    return res.json({ success: false, message: '该手机号已登记过读者信息' });
  }
  const reader = {
    id: idCounters.reader++,
    name,
    phone,
    address: address || '',
    createTime: todayStr()
  };
  db.readers.push(reader);
  saveData();
  res.json({ success: true, data: reader, message: '读者登记成功' });
});

backend.put('/api/readers/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const { name, phone, address } = req.body;
  const reader = db.readers.find(r => r.id === id);
  if (!reader) return res.json({ success: false, message: '读者不存在' });
  if (phone && phone !== reader.phone) {
    const exists = db.readers.find(r => r.phone === phone);
    if (exists) return res.json({ success: false, message: '该手机号已被其他读者使用' });
  }
  if (name) reader.name = name;
  if (phone) reader.phone = phone;
  if (address !== undefined) reader.address = address;
  saveData();
  res.json({ success: true, data: reader, message: '读者信息更新成功' });
});

backend.delete('/api/readers/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const activeBorrows = db.borrowRecords.filter(r => r.readerId === id && !r.returned);
  if (activeBorrows.length > 0) {
    return res.json({ success: false, message: '该读者还有未归还的绘本，无法删除' });
  }
  db.readers = db.readers.filter(r => r.id !== id);
  saveData();
  res.json({ success: true, message: '读者已删除' });
});

backend.get('/api/books', (req, res) => {
  const { keyword, category, status } = req.query;
  let list = [...db.books];
  if (keyword) {
    const kw = keyword.toLowerCase();
    list = list.filter(b => b.title.toLowerCase().includes(kw) || b.isbn.includes(kw) || (b.author && b.author.toLowerCase().includes(kw)));
  }
  if (category) list = list.filter(b => b.category === category);
  if (status) list = list.filter(b => b.status === status);
  res.json({ success: true, data: list });
});

backend.get('/api/books/categories', (req, res) => {
  const cats = [...new Set(db.books.map(b => b.category).filter(c => c))];
  res.json({ success: true, data: cats });
});

backend.post('/api/books', (req, res) => {
  const { title, isbn, category, author } = req.body;
  if (!title) return res.json({ success: false, message: '绘本名称不能为空' });
  const book = {
    id: idCounters.book++,
    title,
    isbn: isbn || '',
    category: category || '未分类',
    author: author || '',
    status: 'available',
    createTime: todayStr()
  };
  db.books.push(book);
  saveData();
  res.json({ success: true, data: book, message: '绘本添加成功' });
});

backend.put('/api/books/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const book = db.books.find(b => b.id === id);
  if (!book) return res.json({ success: false, message: '绘本不存在' });
  const fields = ['title', 'isbn', 'category', 'author'];
  fields.forEach(f => {
    if (req.body[f] !== undefined) book[f] = req.body[f];
  });
  saveData();
  res.json({ success: true, data: book, message: '绘本信息更新成功' });
});

backend.delete('/api/books/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const book = db.books.find(b => b.id === id);
  if (!book) return res.json({ success: false, message: '绘本不存在' });
  if (book.status === 'borrowed') {
    return res.json({ success: false, message: '该绘本正在借阅中，无法删除' });
  }
  db.books = db.books.filter(b => b.id !== id);
  saveData();
  res.json({ success: true, message: '绘本已删除' });
});

backend.post('/api/borrow', (req, res) => {
  const { readerId, bookIds, borrowDate } = req.body;
  if (!readerId || !bookIds || !Array.isArray(bookIds) || bookIds.length === 0) {
    return res.json({ success: false, message: '请选择读者和要借阅的绘本' });
  }
  const reader = db.readers.find(r => r.id === readerId);
  if (!reader) return res.json({ success: false, message: '读者不存在' });

  const currentActive = getActiveBorrowCount(readerId);
  const willBorrow = bookIds.length;
  if (currentActive + willBorrow > MAX_BORROW_LIMIT) {
    const canBorrow = MAX_BORROW_LIMIT - currentActive;
    return res.json({
      success: false,
      message: `该读者已借阅 ${currentActive} 本，最多还能借 ${canBorrow} 本，借阅上限为 ${MAX_BORROW_LIMIT} 本`,
      currentActive,
      maxBorrowLimit: MAX_BORROW_LIMIT,
      canBorrowCount: canBorrow
    });
  }

  const actualDate = borrowDate || todayStr();
  const dueDate = addDays(actualDate, BORROW_DAYS);
  const created = [];

  for (const bid of bookIds) {
    const book = db.books.find(b => b.id === bid);
    if (!book) continue;
    if (book.status === 'borrowed') {
      return res.json({ success: false, message: `绘本《${book.title}》已被借出` });
    }
  }

  for (const bid of bookIds) {
    const book = db.books.find(b => b.id === bid);
    if (!book) continue;
    const record = {
      id: idCounters.borrow++,
      readerId,
      bookId: bid,
      borrowDate: actualDate,
      dueDate,
      returnDate: null,
      returned: false,
      renewCount: 0
    };
    db.borrowRecords.push(record);
    book.status = 'borrowed';
    created.push(record);
  }

  saveData();
  res.json({
    success: true,
    data: created.map(r => enrichRecord(r, actualDate)),
    message: `成功借出 ${created.length} 本绘本，最晚归还日期：${dueDate}`,
    dueDate
  });
});

backend.post('/api/renew', (req, res) => {
  const { recordId } = req.body;
  if (!recordId) {
    return res.json({ success: false, message: '请选择要续借的借阅记录' });
  }
  const today = todayStr();
  const record = db.borrowRecords.find(r => r.id === parseInt(recordId));
  if (!record) {
    return res.json({ success: false, message: '借阅记录不存在' });
  }
  if (record.returned) {
    return res.json({ success: false, message: '该绘本已归还，无法续借' });
  }
  if (today > record.dueDate) {
    return res.json({ success: false, message: '该借阅已逾期，无法续借，请先归还并缴纳罚金' });
  }
  const currentRenewCount = record.renewCount || 0;
  if (currentRenewCount >= MAX_RENEW_COUNT) {
    return res.json({ success: false, message: `该绘本已续借 ${currentRenewCount} 次，达到最大续借次数（${MAX_RENEW_COUNT} 次）` });
  }

  record.dueDate = addDays(record.dueDate, BORROW_DAYS);
  record.renewCount = currentRenewCount + 1;
  saveData();

  const enriched = enrichRecord(record, today);
  res.json({
    success: true,
    data: enriched,
    message: `续借成功！最晚归还日期延长至 ${record.dueDate}（还可续借 ${MAX_RENEW_COUNT - record.renewCount} 次）`
  });
});

backend.post('/api/return', (req, res) => {
  const { recordIds, returnDate } = req.body;
  if (!recordIds || !Array.isArray(recordIds) || recordIds.length === 0) {
    return res.json({ success: false, message: '请选择要归还的借阅记录' });
  }
  const actualDate = returnDate || todayStr();
  const processed = [];
  const totalFine = 0;
  const fineDetails = [];

  for (const rid of recordIds) {
    const record = db.borrowRecords.find(r => r.id === rid);
    if (!record || record.returned) continue;

    const fine = calcFine(record, actualDate);
    record.returned = true;
    record.returnDate = actualDate;
    record.fineAmount = fine;

    const book = db.books.find(b => b.id === record.bookId);
    if (book) book.status = 'available';

    const enriched = enrichRecord({ ...record }, actualDate);
    processed.push(enriched);
    if (fine > 0) {
      fineDetails.push(`《${enriched.bookTitle}》逾期${enriched.overdueDays}天，罚金${fine}元`);
    }
  }

  const sumFine = processed.reduce((s, r) => s + r.fine, 0);
  saveData();

  let message = `成功归还 ${processed.length} 本绘本`;
  if (sumFine > 0) {
    message += `，累计逾期罚金 ${sumFine} 元（${fineDetails.join('；')}）`;
  }
  res.json({ success: true, data: processed, totalFine: sumFine, fineDetails, message });
});

backend.get('/api/borrow-records', (req, res) => {
  const { readerId, bookCategory, status, keyword, checkDate } = req.query;
  const today = checkDate || todayStr();
  let list = db.borrowRecords.map(r => enrichRecord(r, today));

  if (readerId) list = list.filter(r => r.readerId === parseInt(readerId));
  if (bookCategory) list = list.filter(r => r.bookCategory === bookCategory);
  if (status) {
    if (status === 'active') list = list.filter(r => !r.returned);
    else if (status === 'returned') list = list.filter(r => r.returned);
    else if (status === 'overdue') list = list.filter(r => r.isOverdue);
    else if (status === 'dueTomorrow') list = list.filter(r => r.isDueTomorrow);
  }
  if (keyword) {
    const kw = keyword.toLowerCase();
    list = list.filter(r =>
      r.readerName.toLowerCase().includes(kw) ||
      r.bookTitle.toLowerCase().includes(kw) ||
      r.bookIsbn.includes(kw)
    );
  }

  list.sort((a, b) => {
    if (a.returned !== b.returned) return a.returned ? 1 : -1;
    return new Date(b.borrowDate) - new Date(a.borrowDate);
  });

  const totalFine = list.filter(r => !r.returned).reduce((s, r) => s + r.fine, 0);
  res.json({ success: true, data: list, totalFine });
});

backend.get('/api/reminders', (req, res) => {
  const { checkDate } = req.query;
  const today = checkDate || todayStr();
  const tomorrow = addDays(today, 1);

  const dueTomorrow = db.borrowRecords
    .filter(r => !r.returned && r.dueDate === tomorrow)
    .map(r => enrichRecord(r, today));

  const overdue = db.borrowRecords
    .filter(r => !r.returned && today > r.dueDate)
    .map(r => enrichRecord(r, today))
    .sort((a, b) => b.overdueDays - a.overdueDays);

  const totalOverdueFine = overdue.reduce((s, r) => s + r.fine, 0);

  res.json({
    success: true,
    data: {
      today,
      tomorrow,
      dueTomorrow,
      overdue,
      totalOverdueFine,
      dueTomorrowCount: dueTomorrow.length,
      overdueCount: overdue.length
    }
  });
});

backend.get('/api/reader/:id/borrow-history', (req, res) => {
  const id = parseInt(req.params.id);
  const { checkDate } = req.query;
  const today = checkDate || todayStr();
  const records = db.borrowRecords
    .filter(r => r.readerId === id)
    .map(r => enrichRecord(r, today))
    .sort((a, b) => new Date(b.borrowDate) - new Date(a.borrowDate));

  const activeCount = getActiveBorrowCount(id);
  const activeBooks = records.filter(r => !r.returned);
  const totalFine = activeBooks.reduce((s, r) => s + r.fine, 0);

  res.json({
    success: true,
    data: records,
    activeCount,
    maxBorrowLimit: MAX_BORROW_LIMIT,
    canBorrowCount: MAX_BORROW_LIMIT - activeCount,
    totalFine
  });
});

backend.post('/api/simulate', (req, res) => {
  const { type, days, scenarios } = req.body;
  const today = todayStr();
  const results = [];

  if (type === 'time-travel' && days !== undefined && days !== null) {
    const simDate = addDays(today, days);
    const active = db.borrowRecords
      .filter(r => !r.returned)
      .map(r => enrichRecord(r, simDate));

    const overdue = active.filter(r => r.isOverdue);
    const dueTomorrow = active.filter(r => r.isDueTomorrow);
    const totalFine = overdue.reduce((s, r) => s + r.fine, 0);

    results.push({
      simDate,
      activeCount: active.length,
      overdueCount: overdue.length,
      dueTomorrowCount: dueTomorrow.length,
      totalFine,
      overdueList: overdue.map(r => ({
        recordId: r.id,
        reader: r.readerName,
        book: r.bookTitle,
        dueDate: r.dueDate,
        overdueDays: r.overdueDays,
        fine: r.fine
      })),
      dueTomorrowList: dueTomorrow.map(r => ({
        recordId: r.id,
        reader: r.readerName,
        book: r.bookTitle,
        dueDate: r.dueDate
      }))
    });

    return res.json({
      success: true,
      message: `时间模拟：${days >= 0 ? '前进' : '后退'} ${Math.abs(days)} 天至 ${simDate}`,
      data: results[0]
    });
  }

  if (type === 'scenarios' && scenarios) {
    const results = [];
    scenarios.forEach((scenario, idx) => {
      const simDate = addDays(today, scenario.daysOffset || 0);
      const description = scenario.description || `场景 ${idx + 1}`;

      const active = db.borrowRecords
        .filter(r => !r.returned)
        .map(r => enrichRecord(r, simDate));

      results.push({
        scenario: description,
        simDate,
        activeCount: active.length,
        overdueCount: active.filter(r => r.isOverdue).length,
        dueTomorrowCount: active.filter(r => r.isDueTomorrow).length,
        totalFine: active.filter(r => r.isOverdue).reduce((s, r) => s + r.fine, 0),
        details: active
          .filter(r => r.isOverdue || r.isDueTomorrow)
          .map(r => ({
            reader: r.readerName,
            book: r.bookTitle,
            status: r.isOverdue ? `逾期${r.overdueDays}天` : '明日到期',
            fine: r.fine,
            dueDate: r.dueDate
          }))
      });
    });

    return res.json({
      success: true,
      message: `成功模拟 ${results.length} 组场景`,
      data: results
    });
  }

  res.json({ success: false, message: '无效的模拟参数' });
});

backend.post('/api/reset-data', (req, res) => {
  db = { readers: [], books: [], borrowRecords: [] };
  idCounters = { reader: 1, book: 1, borrow: 1 };
  seedMockData();
  res.json({ success: true, message: '数据已重置并重新生成模拟数据' });
});

const frontend = express();
frontend.use(cors());
frontend.use(express.static(path.join(__dirname, 'public')));

loadData();
seedMockData();

backend.listen(BACKEND_PORT, () => {
  console.log(`📚 绘本馆后端API服务已启动: http://localhost:${BACKEND_PORT}`);
});

frontend.listen(FRONTEND_PORT, () => {
  console.log(`🖥️  绘本馆管理页面已启动: http://localhost:${FRONTEND_PORT}`);
});
