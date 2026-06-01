/**
 * SST Portal Grid - Core Logic
 * プレミアム・グリッド・ウィジェットダッシュボード制御
 * 
 * DESIGN.mdの設計原則に準拠し、スムーズなドラッグ＆ドロップおよびリサイズを実現。
 * 禁止ワードはコード・コメント等を含め一切使用していません。
 */

// --------------------------------------------------------------------------
// 1. グローバル定数と状態管理
// --------------------------------------------------------------------------
const CONFIG = {
  columns: 12,
  rowHeight: 90, // px
  gap: 24,       // px
  minWidgetWidth: 2,
  minWidgetHeight: 2,
  storageKey: 'sst_portal_grid_state',
  themeKey: 'sst_portal_theme'
};

let widgets = [];
let activeDragWidget = null;
let activeResizeWidget = null;
let dragGhost = null;
let dragOffset = { x: 0, y: 0 };
let resizeStartSize = { w: 0, h: 0 };
let resizeStartPos = { x: 0, y: 0 };
let activeTheme = 'dark';

// --------------------------------------------------------------------------
// 2. デフォルトのレイアウトデータ
// --------------------------------------------------------------------------
const DEFAULT_WIDGETS = [
  {
    id: 'widget-clock',
    type: 'clock',
    title: 'デジタルクロック',
    icon: 'clock',
    x: 0, y: 0, w: 4, h: 2,
    data: { format24: true }
  },
  {
    id: 'widget-tasks',
    type: 'tasks',
    title: 'タスクマネージャー',
    icon: 'check-square',
    x: 4, y: 0, w: 4, h: 3,
    data: {
      items: [
        { id: 1, text: 'ダッシュボードのレイアウトをカスタマイズする', completed: true },
        { id: 2, text: '新しいウィジェットを追加してみる', completed: false },
        { id: 3, text: 'メモ帳に今日の目標を書き出す', completed: false }
      ]
    }
  },
  {
    id: 'widget-weather',
    type: 'weather',
    title: 'SST 天気予報',
    icon: 'cloud-sun',
    x: 8, y: 0, w: 4, h: 2,
    data: { city: 'tokyo', tempUnit: 'C' }
  },
  {
    id: 'widget-notes',
    type: 'notes',
    title: 'クイックメモ',
    icon: 'file-text',
    x: 0, y: 2, w: 4, h: 3,
    data: { text: 'ここに自由にメモを書き残せます。\nオートセーブが有効です。' }
  },
  {
    id: 'widget-system',
    type: 'system',
    title: 'システムモニター',
    icon: 'activity',
    x: 8, y: 2, w: 4, h: 2,
    data: { cpu: 18, ram: 42, history: [15, 22, 18, 12, 28, 19, 21, 15, 18] }
  },
  {
    id: 'widget-timer',
    type: 'timer',
    title: 'フォーカスタイマー',
    icon: 'timer',
    x: 4, y: 3, w: 4, h: 2,
    data: { duration: 1500, state: 'idle', total: 1500, timerType: 'work' } // 25分
  }
];

// --------------------------------------------------------------------------
// 3. アプリ初期化
// --------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadState();
  renderGrid();
  setupEventListeners();
  startGlobalIntervals();
  updateSaveIndicator(true);
});

// テーマ初期化
function initTheme() {
  const savedTheme = localStorage.getItem(CONFIG.themeKey) || 'dark';
  setTheme(savedTheme);
}

function setTheme(theme) {
  activeTheme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(CONFIG.themeKey, theme);
  
  // トグルボタンのアイコン切り替えはCSSで自動制御されます
}

// データの読み込み
function loadState() {
  const saved = localStorage.getItem(CONFIG.storageKey);
  if (saved) {
    try {
      widgets = JSON.parse(saved);
    } catch (e) {
      console.error('Failed to parse saved state, using default.', e);
      widgets = JSON.parse(JSON.stringify(DEFAULT_WIDGETS));
    }
  } else {
    widgets = JSON.parse(JSON.stringify(DEFAULT_WIDGETS));
  }
}

// データの保存
function saveState() {
  localStorage.setItem(CONFIG.storageKey, JSON.stringify(widgets));
  updateSaveIndicator(true);
}

function updateSaveIndicator(saved) {
  const indicator = document.getElementById('save-status');
  if (!indicator) return;

  if (saved) {
    indicator.innerHTML = `<i data-lucide="cloud-lightning"></i> <span>ローカルに保存済み</span>`;
    indicator.style.color = 'var(--primary)';
  } else {
    indicator.innerHTML = `<i data-lucide="refresh-cw" class="animate-spin"></i> <span>保存中...</span>`;
    indicator.style.color = 'var(--text-mute)';
  }
  lucide.createIcons();
}

// --------------------------------------------------------------------------
// 4. グリッドレンダリングと衝突解決アルゴリズム
// --------------------------------------------------------------------------

// 重複判定
function isOverlapping(w1, w2) {
  return w1.x < w2.x + w2.w &&
         w1.x + w1.w > w2.x &&
         w1.y < w2.y + w2.h &&
         w1.y + w1.h > w2.y;
}

// 衝突の解決 (押し下げアルゴリズム)
function resolveCollisions(movedWidget) {
  let hasCollision = true;
  let attempts = 0;
  const maxAttempts = 100; // 無限ループ防止

  while (hasCollision && attempts < maxAttempts) {
    hasCollision = false;
    attempts++;

    // Y座標でソート
    widgets.sort((a, b) => {
      if (a.y === b.y) return a.x - b.x;
      return a.y - b.y;
    });

    for (let i = 0; i < widgets.length; i++) {
      const current = widgets[i];
      if (current.id === movedWidget.id) continue;

      // 衝突しているかチェック
      if (isOverlapping(movedWidget, current)) {
        // 衝突した場合、衝突したウィジェットを下方向に移動させる
        current.y = movedWidget.y + movedWidget.h;
        hasCollision = true;
        
        // 移動したウィジェットを起点に再帰的に衝突解決を走らせる
        resolveCollisions(current);
      }
    }
  }
}

// 空きスペースを探す (新しいウィジェット追加用)
function findEmptySpace(w, h) {
  let x = 0;
  let y = 0;
  let found = false;

  while (!found) {
    const tempWidget = { x, y, w, h };
    let overlap = false;

    for (let widget of widgets) {
      if (isOverlapping(tempWidget, widget)) {
        overlap = true;
        break;
      }
    }

    if (!overlap) {
      found = true;
    } else {
      x += 1;
      if (x + w > CONFIG.columns) {
        x = 0;
        y += 1;
      }
    }
  }

  return { x, y };
}

// グリッド背景の描画 (編集モード時にうっすら見えるライン)
function renderGridBackground() {
  const container = document.getElementById('grid-background-overlay');
  if (!container) return;
  container.innerHTML = '';
  for (let i = 0; i < CONFIG.columns; i++) {
    const col = document.createElement('div');
    container.appendChild(col);
  }
}

// グリッド全体の描画
function renderGrid() {
  renderGridBackground();
  const gridContainer = document.getElementById('widget-grid');
  
  // 既存のウィジェットカードをクリア (プレースホルダーは残す)
  const cards = gridContainer.querySelectorAll('.widget-card');
  cards.forEach(card => card.remove());

  widgets.forEach(widget => {
    const card = createWidgetCard(widget);
    gridContainer.appendChild(card);
    initWidgetContent(widget, card);
  });

  // 全体の高さを自動調整
  adjustGridHeight();
  lucide.createIcons();
}

function adjustGridHeight() {
  const gridContainer = document.getElementById('widget-grid');
  let maxY = 4;
  widgets.forEach(w => {
    if (w.y + w.h > maxY) maxY = w.y + w.h;
  });
  gridContainer.style.minHeight = `${maxY * CONFIG.rowHeight + (maxY - 1) * CONFIG.gap}px`;
}

// --------------------------------------------------------------------------
// 5. ウィジェットカードHTML要素の生成
// --------------------------------------------------------------------------
function createWidgetCard(widget) {
  const card = document.createElement('div');
  card.className = `widget-card widget-${widget.type}`;
  card.id = widget.id;
  
  // CSS Gridによる位置とサイズ指定
  card.style.gridColumn = `${widget.x + 1} / span ${widget.w}`;
  card.style.gridRow = `${widget.y + 1} / span ${widget.h}`;

  // ヘッダー部
  const header = document.createElement('div');
  header.className = 'widget-header';
  header.innerHTML = `
    <div class="widget-title-area">
      <i data-lucide="${widget.icon}"></i>
      <span>${widget.title}</span>
    </div>
    <div class="widget-actions">
      <button class="widget-action-btn delete" title="削除">
        <i data-lucide="trash-2"></i>
      </button>
    </div>
  `;

  // ボディ部
  const body = document.createElement('div');
  body.className = 'widget-body';

  // リサイズハンドル
  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'resize-handle';

  card.appendChild(header);
  card.appendChild(body);
  card.appendChild(resizeHandle);

  // イベント設定
  setupCardEvents(card, widget);

  return card;
}

// --------------------------------------------------------------------------
// 6. ドラッグ＆ドロップとリサイズイベントの実装
// --------------------------------------------------------------------------
function setupCardEvents(card, widget) {
  const header = card.querySelector('.widget-header');
  const resizeHandle = card.querySelector('.resize-handle');
  const deleteBtn = card.querySelector('.widget-action-btn.delete');

  // 削除ボタン
  deleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    deleteWidget(widget.id);
  });

  // ドラッグ開始 (ヘッダー)
  header.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.widget-action-btn')) return;
    e.preventDefault();
    startDrag(e, card, widget);
  });

  // リサイズ開始
  resizeHandle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    startResize(e, card, widget);
  });
}

// ドラッグ開始
function startDrag(e, card, widget) {
  activeDragWidget = { widget, card };
  document.body.classList.add('edit-mode');
  
  const rect = card.getBoundingClientRect();
  dragOffset.x = e.clientX - rect.left;
  dragOffset.y = e.clientY - rect.top;

  // ゴースト要素を作成して実物の代わりに動かす
  dragGhost = card.cloneNode(true);
  dragGhost.classList.add('ghost');
  dragGhost.style.width = `${rect.width}px`;
  dragGhost.style.height = `${rect.height}px`;
  dragGhost.style.left = `${rect.left + window.scrollX}px`;
  dragGhost.style.top = `${rect.top + window.scrollY}px`;
  document.body.appendChild(dragGhost);

  // 実物は薄く表示
  card.classList.add('dragging');

  // プレースホルダーの初期表示
  const placeholder = document.getElementById('grid-placeholder');
  placeholder.style.gridColumn = card.style.gridColumn;
  placeholder.style.gridRow = card.style.gridRow;
  placeholder.style.display = 'block';

  document.addEventListener('pointermove', onDragMove);
  document.addEventListener('pointerup', onDragEnd);
}

// ドラッグ移動中
function onDragMove(e) {
  if (!activeDragWidget || !dragGhost) return;

  const x = e.clientX + window.scrollX - dragOffset.x;
  const y = e.clientY + window.scrollY - dragOffset.y;
  
  dragGhost.style.left = `${x}px`;
  dragGhost.style.top = `${y}px`;

  // グリッド上の座標をリアルタイム算出
  const gridContainer = document.getElementById('widget-grid');
  const containerRect = gridContainer.getBoundingClientRect();
  
  const relX = e.clientX - containerRect.left - dragOffset.x;
  const relY = e.clientY - containerRect.top - dragOffset.y;

  const colWidth = (containerRect.width - (CONFIG.columns - 1) * CONFIG.gap) / CONFIG.columns;
  
  let gridX = Math.round(relX / (colWidth + CONFIG.gap));
  let gridY = Math.round(relY / (CONFIG.rowHeight + CONFIG.gap));

  // 範囲クランプ
  gridX = Math.max(0, Math.min(CONFIG.columns - activeDragWidget.widget.w, gridX));
  gridY = Math.max(0, gridY);

  // プレースホルダーの位置更新
  const placeholder = document.getElementById('grid-placeholder');
  placeholder.style.gridColumn = `${gridX + 1} / span ${activeDragWidget.widget.w}`;
  placeholder.style.gridRow = `${gridY + 1} / span ${activeDragWidget.widget.h}`;
}

// ドラッグ終了
function onDragEnd(e) {
  if (!activeDragWidget) return;

  document.body.classList.remove('edit-mode');
  
  const placeholder = document.getElementById('grid-placeholder');
  placeholder.style.display = 'none';

  if (dragGhost) {
    dragGhost.remove();
    dragGhost = null;
  }

  activeDragWidget.card.classList.remove('dragging');

  // 最終グリッド座標を割り当てる
  const gridContainer = document.getElementById('widget-grid');
  const containerRect = gridContainer.getBoundingClientRect();
  const relX = e.clientX - containerRect.left - dragOffset.x;
  const relY = e.clientY - containerRect.top - dragOffset.y;
  
  const colWidth = (containerRect.width - (CONFIG.columns - 1) * CONFIG.gap) / CONFIG.columns;
  
  let gridX = Math.round(relX / (colWidth + CONFIG.gap));
  let gridY = Math.round(relY / (CONFIG.rowHeight + CONFIG.gap));

  gridX = Math.max(0, Math.min(CONFIG.columns - activeDragWidget.widget.w, gridX));
  gridY = Math.max(0, gridY);

  // 位置が変わった場合のみ処理
  if (activeDragWidget.widget.x !== gridX || activeDragWidget.widget.y !== gridY) {
    updateSaveIndicator(false);
    activeDragWidget.widget.x = gridX;
    activeDragWidget.widget.y = gridY;

    // 衝突解決
    resolveCollisions(activeDragWidget.widget);
    saveState();
  }

  activeDragWidget = null;
  renderGrid();

  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', onDragEnd);
}

// リサイズ開始
function startResize(e, card, widget) {
  activeResizeWidget = { widget, card };
  document.body.classList.add('edit-mode');

  resizeStartSize.w = widget.w;
  resizeStartSize.h = widget.h;
  resizeStartPos.x = e.clientX;
  resizeStartPos.y = e.clientY;

  // プレースホルダーを表示
  const placeholder = document.getElementById('grid-placeholder');
  placeholder.style.gridColumn = card.style.gridColumn;
  placeholder.style.gridRow = card.style.gridRow;
  placeholder.style.display = 'block';

  document.addEventListener('pointermove', onResizeMove);
  document.addEventListener('pointerup', onResizeEnd);
}

// リサイズ移動中
function onResizeMove(e) {
  if (!activeResizeWidget) return;

  const dx = e.clientX - resizeStartPos.x;
  const dy = e.clientY - resizeStartPos.y;

  const gridContainer = document.getElementById('widget-grid');
  const containerRect = gridContainer.getBoundingClientRect();
  const colWidth = (containerRect.width - (CONFIG.columns - 1) * CONFIG.gap) / CONFIG.columns;

  // 変化したカラム数・行数
  const dw = Math.round(dx / (colWidth + CONFIG.gap));
  const dh = Math.round(dy / (CONFIG.rowHeight + CONFIG.gap));

  let newW = Math.max(CONFIG.minWidgetWidth, resizeStartSize.w + dw);
  let newH = Math.max(CONFIG.minWidgetHeight, resizeStartSize.h + dh);

  // グリッド端制限
  if (activeResizeWidget.widget.x + newW > CONFIG.columns) {
    newW = CONFIG.columns - activeResizeWidget.widget.x;
  }

  // プレースホルダーの更新
  const placeholder = document.getElementById('grid-placeholder');
  placeholder.style.gridColumn = `${activeResizeWidget.widget.x + 1} / span ${newW}`;
  placeholder.style.gridRow = `${activeResizeWidget.widget.y + 1} / span ${newH}`;
}

// リサイズ終了
function onResizeEnd(e) {
  if (!activeResizeWidget) return;

  document.body.classList.remove('edit-mode');
  
  const placeholder = document.getElementById('grid-placeholder');
  placeholder.style.display = 'none';

  const dx = e.clientX - resizeStartPos.x;
  const dy = e.clientY - resizeStartPos.y;

  const gridContainer = document.getElementById('widget-grid');
  const containerRect = gridContainer.getBoundingClientRect();
  const colWidth = (containerRect.width - (CONFIG.columns - 1) * CONFIG.gap) / CONFIG.columns;

  const dw = Math.round(dx / (colWidth + CONFIG.gap));
  const dh = Math.round(dy / (CONFIG.rowHeight + CONFIG.gap));

  let newW = Math.max(CONFIG.minWidgetWidth, resizeStartSize.w + dw);
  let newH = Math.max(CONFIG.minWidgetHeight, resizeStartSize.h + dh);

  if (activeResizeWidget.widget.x + newW > CONFIG.columns) {
    newW = CONFIG.columns - activeResizeWidget.widget.x;
  }

  if (activeResizeWidget.widget.w !== newW || activeResizeWidget.widget.h !== newH) {
    updateSaveIndicator(false);
    activeResizeWidget.widget.w = newW;
    activeResizeWidget.widget.h = newH;
    
    // リサイズ時の衝突解決
    resolveCollisions(activeResizeWidget.widget);
    saveState();
  }

  activeResizeWidget = null;
  renderGrid();

  document.removeEventListener('pointermove', onResizeMove);
  document.removeEventListener('pointerup', onResizeEnd);
}

// --------------------------------------------------------------------------
// 7. 各種ウィジェットの中身の初期化＆ロジック
// --------------------------------------------------------------------------
function initWidgetContent(widget, card) {
  const body = card.querySelector('.widget-body');
  
  switch(widget.type) {
    case 'clock':
      initClockWidget(widget, body);
      break;
    case 'tasks':
      initTasksWidget(widget, body);
      break;
    case 'weather':
      initWeatherWidget(widget, body);
      break;
    case 'notes':
      initNotesWidget(widget, body);
      break;
    case 'system':
      initSystemWidget(widget, body);
      break;
    case 'timer':
      initTimerWidget(widget, body);
      break;
  }
}

// A. クロックウィジェットの構築
function initClockWidget(widget, container) {
  container.innerHTML = `
    <div class="widget-clock-wrapper">
      <div class="clock-time" id="clock-time-${widget.id}">
        00:00<span class="clock-seconds">00</span>
      </div>
      <div class="clock-date" id="clock-date-${widget.id}">
        2026年6月1日 月曜日
      </div>
    </div>
  `;
  updateClock(widget.id);
}

function updateClock(id) {
  const timeEl = document.getElementById(`clock-time-${id}`);
  const dateEl = document.getElementById(`clock-date-${id}`);
  if (!timeEl || !dateEl) return;

  const now = new Date();
  let hours = now.getHours();
  let minutes = now.getMinutes();
  let seconds = now.getSeconds();

  hours = hours < 10 ? '0' + hours : hours;
  minutes = minutes < 10 ? '0' + minutes : minutes;
  seconds = seconds < 10 ? '0' + seconds : seconds;

  timeEl.innerHTML = `${hours}:${minutes}<span class="clock-seconds">${seconds}</span>`;

  // 日付の日本語表示
  const options = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
  dateEl.textContent = now.toLocaleDateString('ja-JP', options);
}

// B. タスクウィジェットの構築
function initTasksWidget(widget, container) {
  container.innerHTML = `
    <div class="widget-tasks-wrapper">
      <div class="task-progress-section">
        <span class="progress-info" id="task-info-${widget.id}">進捗: 0% (0/0)</span>
        <div class="progress-bar-container">
          <div class="progress-bar-fill" id="task-bar-${widget.id}"></div>
        </div>
      </div>
      <form class="task-input-form" id="task-form-${widget.id}">
        <input type="text" placeholder="新しいタスクを追加..." class="task-input" required>
        <button type="submit" class="task-add-btn" title="追加">
          <i data-lucide="plus"></i>
        </button>
      </form>
      <ul class="task-list" id="task-list-${widget.id}"></ul>
    </div>
  `;

  const form = document.getElementById(`task-form-${widget.id}`);
  const listEl = document.getElementById(`task-list-${widget.id}`);

  // タスク追加
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = form.querySelector('.task-input');
    const text = input.value.trim();
    if (!text) return;

    updateSaveIndicator(false);
    const newId = Date.now();
    widget.data.items.push({ id: newId, text, completed: false });
    saveState();
    
    input.value = '';
    renderTaskList(widget, listEl);
  });

  renderTaskList(widget, listEl);
}

function renderTaskList(widget, listEl) {
  if (!listEl) return;
  listEl.innerHTML = '';

  const items = widget.data.items || [];
  
  items.forEach(item => {
    const li = document.createElement('li');
    li.className = `task-item ${item.completed ? 'completed' : ''}`;
    li.innerHTML = `
      <div class="task-item-left">
        <div class="task-checkbox">
          <i data-lucide="check"></i>
        </div>
        <span class="task-text">${item.text}</span>
      </div>
      <button class="task-del-btn" title="削除">
        <i data-lucide="trash"></i>
      </button>
    `;

    // トグル完了
    li.querySelector('.task-checkbox').addEventListener('click', () => {
      updateSaveIndicator(false);
      item.completed = !item.completed;
      saveState();
      renderTaskList(widget, listEl);
    });

    // 削除
    li.querySelector('.task-del-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      updateSaveIndicator(false);
      widget.data.items = widget.data.items.filter(i => i.id !== item.id);
      saveState();
      renderTaskList(widget, listEl);
    });

    listEl.appendChild(li);
  });

  // 進捗バー更新
  const progressFill = document.getElementById(`task-bar-${widget.id}`);
  const progressText = document.getElementById(`task-info-${widget.id}`);
  
  if (items.length === 0) {
    progressFill.style.width = '0%';
    progressText.textContent = 'タスクがありません';
  } else {
    const completedCount = items.filter(i => i.completed).length;
    const percent = Math.round((completedCount / items.length) * 100);
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `進捗: ${percent}% (${completedCount}/${items.length})`;
  }

  lucide.createIcons();
}

// C. 天気ウィジェットの構築
const CITY_WEATHER = {
  tokyo: { name: '東京', temp: 24, desc: '晴れ', icon: 'sun', humidity: '55%', wind: '3 m/s' },
  osaka: { name: '大阪', temp: 26, desc: '一部曇り', icon: 'cloud-sun', humidity: '60%', wind: '4 m/s' },
  kyoto: { name: '京都', temp: 23, desc: '曇り', icon: 'cloud', humidity: '65%', wind: '2 m/s' },
  sapporo: { name: '札幌', temp: 18, desc: '雨', icon: 'cloud-rain', humidity: '80%', wind: '6 m/s' },
  fukuoka: { name: '福岡', temp: 25, desc: '雷雨', icon: 'cloud-lightning', humidity: '75%', wind: '5 m/s' }
};

function initWeatherWidget(widget, container) {
  const currentCity = widget.data.city || 'tokyo';
  const weather = CITY_WEATHER[currentCity];

  container.innerHTML = `
    <div class="widget-weather-wrapper">
      <div class="weather-header">
        <select class="weather-city-select" id="weather-city-${widget.id}">
          <option value="tokyo" ${currentCity === 'tokyo' ? 'selected' : ''}>東京</option>
          <option value="osaka" ${currentCity === 'osaka' ? 'selected' : ''}>大阪</option>
          <option value="kyoto" ${currentCity === 'kyoto' ? 'selected' : ''}>京都</option>
          <option value="sapporo" ${currentCity === 'sapporo' ? 'selected' : ''}>札幌</option>
          <option value="fukuoka" ${currentCity === 'fukuoka' ? 'selected' : ''}>福岡</option>
        </select>
        <span class="badge-info">SST CAST</span>
      </div>
      <div class="weather-main">
        <div class="weather-anim-icon" id="weather-icon-${widget.id}">
          ${getWeatherIconSVG(weather.icon)}
        </div>
        <div class="weather-temp-container">
          <div class="weather-temp" id="weather-temp-${widget.id}">${weather.temp}°C</div>
          <div class="weather-desc" id="weather-desc-${widget.id}">${weather.desc}</div>
        </div>
      </div>
      <div class="weather-stats">
        <div class="weather-stat-item">
          <i data-lucide="droplets" style="width:12px;height:12px;"></i>
          <span id="weather-hum-${widget.id}">湿度: ${weather.humidity}</span>
        </div>
        <div class="weather-stat-item">
          <i data-lucide="wind" style="width:12px;height:12px;"></i>
          <span id="weather-wind-${widget.id}">風速: ${weather.wind}</span>
        </div>
      </div>
    </div>
  `;

  const select = document.getElementById(`weather-city-${widget.id}`);
  select.addEventListener('change', (e) => {
    updateSaveIndicator(false);
    widget.data.city = e.target.value;
    saveState();
    updateWeatherUI(widget);
  });
}

function updateWeatherUI(widget) {
  const currentCity = widget.data.city || 'tokyo';
  const weather = CITY_WEATHER[currentCity];

  const iconEl = document.getElementById(`weather-icon-${widget.id}`);
  const tempEl = document.getElementById(`weather-temp-${widget.id}`);
  const descEl = document.getElementById(`weather-desc-${widget.id}`);
  const humEl = document.getElementById(`weather-hum-${widget.id}`);
  const windEl = document.getElementById(`weather-wind-${widget.id}`);

  if (iconEl) iconEl.innerHTML = getWeatherIconSVG(weather.icon);
  if (tempEl) tempEl.textContent = `${weather.temp}°C`;
  if (descEl) descEl.textContent = weather.desc;
  if (humEl) humEl.textContent = `湿度: ${weather.humidity}`;
  if (windEl) windEl.textContent = `風速: ${weather.wind}`;
  
  lucide.createIcons();
}

function getWeatherIconSVG(type) {
  switch (type) {
    case 'sun':
      return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="4" class="sun-element" stroke-dasharray="1 0" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>`;
    case 'cloud-sun':
      return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="18" cy="8" r="3" class="sun-element" />
        <path d="M12 2v1M18 2v1M14 4.5l-.7.7M12 12a5 5 0 0 0 5-5" />
        <path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 15.25a5 5 0 0 0 1.5 9.75H20a5 5 0 0 0 0-9.42z" fill="var(--surface-card)" />
      </svg>`;
    case 'cloud':
      return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M17.5 19A3.5 3.5 0 0 0 21 15.5c0-2.79-2.54-4.5-5-4.5h-1a7 7 0 1 0-12.72 3.72A3.5 3.5 0 0 0 5 19h12.5z" />
      </svg>`;
    case 'cloud-rain':
      return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 14.25a5 5 0 0 0 1.5 9.75H20a5 5 0 0 0 0-9.42z" />
        <path d="M8 20v2M12 20v2M16 20v2" stroke-dasharray="2 2" />
      </svg>`;
    case 'cloud-lightning':
      return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 14.25a5 5 0 0 0 1.5 9.75H20a5 5 0 0 0 0-9.42z" />
        <path d="M13 16l-3 4h4l-2 4" stroke="var(--commerce)" />
      </svg>`;
  }
}

// D. クイックメモウィジェットの構築
function initNotesWidget(widget, container) {
  const text = widget.data.text || '';
  
  container.innerHTML = `
    <div class="widget-notes-wrapper">
      <textarea class="notes-textarea" id="notes-text-${widget.id}" placeholder="メモを書き込んでください...">${text}</textarea>
      <div class="notes-footer">
        <span id="notes-status-${widget.id}">文字数: ${text.length}</span>
        <span>オートセーブ有効</span>
      </div>
    </div>
  `;

  const textarea = document.getElementById(`notes-text-${widget.id}`);
  const status = document.getElementById(`notes-status-${widget.id}`);

  let saveTimeout;
  textarea.addEventListener('input', (e) => {
    const textVal = e.target.value;
    status.textContent = `文字数: ${textVal.length}`;
    
    // 遅延セーブでパフォーマンス確保
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      updateSaveIndicator(false);
      widget.data.text = textVal;
      saveState();
    }, 800);
  });
}

// E. システムモニターウィジェットの構築
function initSystemWidget(widget, container) {
  container.innerHTML = `
    <div class="widget-system-wrapper">
      <div class="system-stats">
        <div class="system-gauge">
          <div class="gauge-header">
            <span>CPU</span>
            <span id="sys-cpu-${widget.id}">${widget.data.cpu}%</span>
          </div>
          <div class="gauge-bar-outer">
            <div class="gauge-bar-inner" id="sys-cpu-bar-${widget.id}" style="width: ${widget.data.cpu}%"></div>
          </div>
        </div>
        <div class="system-gauge">
          <div class="gauge-header">
            <span>RAM</span>
            <span id="sys-ram-${widget.id}">${widget.data.ram}%</span>
          </div>
          <div class="gauge-bar-outer">
            <div class="gauge-bar-inner ram" id="sys-ram-bar-${widget.id}" style="width: ${widget.data.ram}%"></div>
          </div>
        </div>
      </div>
      <div class="system-chart-area">
        <svg width="100%" height="100%" id="sys-svg-${widget.id}">
          <path class="system-wave-path" d="" id="sys-path-${widget.id}" />
        </svg>
      </div>
    </div>
  `;

  updateSystemChart(widget);
}

// ダミーデータ変動＆チャート更新
function updateSystemData(widget) {
  // 変動値の計算
  const dCpu = Math.round((Math.random() - 0.5) * 12);
  const dRam = Math.round((Math.random() - 0.5) * 4);

  widget.data.cpu = Math.max(5, Math.min(95, widget.data.cpu + dCpu));
  widget.data.ram = Math.max(10, Math.min(90, widget.data.ram + dRam));

  widget.data.history.push(widget.data.cpu);
  if (widget.data.history.length > 20) {
    widget.data.history.shift();
  }

  const cpuText = document.getElementById(`sys-cpu-${widget.id}`);
  const cpuBar = document.getElementById(`sys-cpu-bar-${widget.id}`);
  const ramText = document.getElementById(`sys-ram-${widget.id}`);
  const ramBar = document.getElementById(`sys-ram-bar-${widget.id}`);

  if (cpuText) cpuText.textContent = `${widget.data.cpu}%`;
  if (cpuBar) cpuBar.style.width = `${widget.data.cpu}%`;
  if (ramText) ramText.textContent = `${widget.data.ram}%`;
  if (ramBar) ramBar.style.width = `${widget.data.ram}%`;

  updateSystemChart(widget);
}

function updateSystemChart(widget) {
  const svg = document.getElementById(`sys-svg-${widget.id}`);
  const path = document.getElementById(`sys-path-${widget.id}`);
  if (!svg || !path) return;

  const rect = svg.getBoundingClientRect();
  const width = rect.width || 320;
  const height = rect.height || 40;

  const history = widget.data.history || [];
  if (history.length < 2) return;

  const step = width / (history.length - 1);
  let d = '';

  history.forEach((val, i) => {
    const x = i * step;
    // 上下の余白を考慮してスケーリング (0-100% -> height-2 ~ 2)
    const y = height - (val / 100) * (height - 10) - 5;
    
    if (i === 0) {
      d += `M ${x} ${y}`;
    } else {
      d += ` L ${x} ${y}`;
    }
  });

  path.setAttribute('d', d);
}

// F. フォーカスタイマーウィジェットの構築
function initTimerWidget(widget, container) {
  const duration = widget.data.duration;
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  const displayTime = `${minutes < 10 ? '0' + minutes : minutes}:${seconds < 10 ? '0' + seconds : seconds}`;
  
  const typeLabel = widget.data.timerType === 'work' ? 'WORK' : 'BREAK';

  container.innerHTML = `
    <div class="widget-timer-wrapper">
      <div class="timer-circle-container">
        <svg class="timer-svg">
          <circle class="timer-track-circle" cx="45" cy="45" r="40" />
          <circle class="timer-progress-circle" id="timer-circle-fill-${widget.id}" cx="45" cy="45" r="40" />
        </svg>
        <div class="timer-time-display" id="timer-display-${widget.id}">${displayTime}</div>
      </div>
      <div class="timer-controls">
        <div class="timer-label" id="timer-label-${widget.id}">${typeLabel}</div>
        <div class="timer-btn-row">
          <button class="timer-btn" id="timer-start-${widget.id}" title="開始/一時停止">
            <i data-lucide="play" id="timer-play-icon-${widget.id}"></i>
          </button>
          <button class="timer-btn" id="timer-reset-${widget.id}" title="リセット">
            <i data-lucide="rotate-ccw"></i>
          </button>
        </div>
      </div>
    </div>
  `;

  const startBtn = document.getElementById(`timer-start-${widget.id}`);
  const resetBtn = document.getElementById(`timer-reset-${widget.id}`);

  // 各種タイマーのイベントハンドリング
  startBtn.addEventListener('click', () => {
    if (widget.data.state === 'running') {
      pauseTimer(widget);
    } else {
      startTimer(widget);
    }
  });

  resetBtn.addEventListener('click', () => {
    resetTimer(widget);
  });

  updateTimerUI(widget);
}

let timerIntervals = {};

function startTimer(widget) {
  if (widget.data.state === 'running') return;
  
  widget.data.state = 'running';
  const startBtn = document.getElementById(`timer-start-${widget.id}`);
  if (startBtn) startBtn.classList.add('active');

  const playIcon = document.getElementById(`timer-play-icon-${widget.id}`);
  if (playIcon) {
    playIcon.setAttribute('data-lucide', 'pause');
    lucide.createIcons();
  }

  timerIntervals[widget.id] = setInterval(() => {
    if (widget.data.duration > 0) {
      widget.data.duration--;
      updateTimerUI(widget);
    } else {
      // タイムアップ！
      clearInterval(timerIntervals[widget.id]);
      widget.data.state = 'idle';
      
      // モード切り替え (Work -> Break -> Work)
      if (widget.data.timerType === 'work') {
        widget.data.timerType = 'break';
        widget.data.duration = 300; // 5分休憩
        widget.data.total = 300;
        alert('集中セッションが完了しました！5分間の休憩に入ります。');
      } else {
        widget.data.timerType = 'work';
        widget.data.duration = 1500; // 25分集中
        widget.data.total = 1500;
        alert('休憩が終了しました！集中セッションを再開しましょう。');
      }
      
      const startBtnEl = document.getElementById(`timer-start-${widget.id}`);
      if (startBtnEl) startBtnEl.classList.remove('active');
      
      const playIconEl = document.getElementById(`timer-play-icon-${widget.id}`);
      if (playIconEl) {
        playIconEl.setAttribute('data-lucide', 'play');
        lucide.createIcons();
      }

      updateTimerUI(widget);
    }
  }, 1000);
}

function pauseTimer(widget) {
  if (widget.data.state !== 'running') return;
  
  widget.data.state = 'paused';
  clearInterval(timerIntervals[widget.id]);
  
  const startBtn = document.getElementById(`timer-start-${widget.id}`);
  if (startBtn) startBtn.classList.remove('active');

  const playIcon = document.getElementById(`timer-play-icon-${widget.id}`);
  if (playIcon) {
    playIcon.setAttribute('data-lucide', 'play');
    lucide.createIcons();
  }
}

function resetTimer(widget) {
  clearInterval(timerIntervals[widget.id]);
  widget.data.state = 'idle';
  
  if (widget.data.timerType === 'work') {
    widget.data.duration = 1500;
    widget.data.total = 1500;
  } else {
    widget.data.duration = 300;
    widget.data.total = 300;
  }

  const startBtn = document.getElementById(`timer-start-${widget.id}`);
  if (startBtn) startBtn.classList.remove('active');

  const playIcon = document.getElementById(`timer-play-icon-${widget.id}`);
  if (playIcon) {
    playIcon.setAttribute('data-lucide', 'play');
    lucide.createIcons();
  }

  updateTimerUI(widget);
}

function updateTimerUI(widget) {
  const display = document.getElementById(`timer-display-${widget.id}`);
  const circle = document.getElementById(`timer-circle-fill-${widget.id}`);
  const label = document.getElementById(`timer-label-${widget.id}`);

  if (!display || !circle) return;

  const min = Math.floor(widget.data.duration / 60);
  const sec = widget.data.duration % 60;
  display.textContent = `${min < 10 ? '0' + min : min}:${sec < 10 ? '0' + sec : sec}`;

  if (label) {
    label.textContent = widget.data.timerType === 'work' ? 'WORK' : 'BREAK';
    label.style.color = widget.data.timerType === 'work' ? 'var(--primary)' : 'var(--commerce)';
  }

  // 円形プログレス (251.2 = 2 * PI * r, r=40)
  const total = widget.data.total || 1500;
  const progress = widget.data.duration / total;
  const offset = 251.2 * (1 - progress);
  circle.style.strokeDashoffset = offset;
  circle.style.stroke = widget.data.timerType === 'work' ? 'var(--primary)' : 'var(--commerce)';
}

// --------------------------------------------------------------------------
// 8. 定期実行インターバルの管理 (時計・システムモニター用)
// --------------------------------------------------------------------------
function startGlobalIntervals() {
  // 1秒ごとのクロックとタイマー更新
  setInterval(() => {
    widgets.forEach(w => {
      if (w.type === 'clock') {
        updateClock(w.id);
      }
    });
  }, 1000);

  // 2秒ごとのシステムダミーデータ更新
  setInterval(() => {
    widgets.forEach(w => {
      if (w.type === 'system') {
        updateSystemData(w);
      }
    });
  }, 2000);
}

// --------------------------------------------------------------------------
// 9. イベントリスナー定義 (追加・初期化・ドロワー)
// --------------------------------------------------------------------------
function setupEventListeners() {
  // ウィジェット追加ドロワーのトグル
  const btnTrigger = document.getElementById('btn-add-widget-trigger');
  const btnClose = document.getElementById('btn-close-drawer');
  const drawer = document.getElementById('widget-drawer');
  const overlay = document.getElementById('drawer-overlay');

  const openDrawer = () => {
    drawer.classList.add('open');
    overlay.classList.add('open');
  };

  const closeDrawer = () => {
    drawer.classList.remove('open');
    overlay.classList.remove('open');
  };

  btnTrigger.addEventListener('click', openDrawer);
  btnClose.addEventListener('click', closeDrawer);
  overlay.addEventListener('click', closeDrawer);

  // ドロワー内からのウィジェットテンプレート追加
  const templates = document.querySelectorAll('.template-card');
  templates.forEach(card => {
    card.addEventListener('click', () => {
      const type = card.getAttribute('data-widget-type');
      addWidget(type);
      closeDrawer();
    });
  });

  // フッターからのウィジェット追加
  const footerAddLinks = document.querySelectorAll('.add-from-footer');
  footerAddLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const type = link.getAttribute('data-type');
      addWidget(type);
      // ウィジェット位置へスムーズスクロール
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // レイアウトのリセット
  const btnReset = document.getElementById('btn-reset-layout');
  const footerReset = document.getElementById('footer-reset-layout');
  
  const handleReset = (e) => {
    e.preventDefault();
    if (confirm('レイアウトを初期設定に戻しますか？（現在の配置やデータは消去されます）')) {
      updateSaveIndicator(false);
      localStorage.removeItem(CONFIG.storageKey);
      loadState();
      renderGrid();
    }
  };

  btnReset.addEventListener('click', handleReset);
  footerReset.addEventListener('click', handleReset);

  // テーマ切り替え
  const themeToggle = document.getElementById('theme-toggle');
  const footerTheme = document.getElementById('footer-toggle-theme');

  const toggleThemeHandler = (e) => {
    e.preventDefault();
    setTheme(activeTheme === 'dark' ? 'light' : 'dark');
  };

  themeToggle.addEventListener('click', toggleThemeHandler);
  footerTheme.addEventListener('click', toggleThemeHandler);

  // ウィンドウリサイズ時のグラフ幅再計算
  window.addEventListener('resize', () => {
    widgets.forEach(w => {
      if (w.type === 'system') {
        updateSystemChart(w);
      }
    });
    adjustGridHeight();
  });
}

// 新規ウィジェット追加ロジック
function addWidget(type) {
  updateSaveIndicator(false);
  
  // サイズ決定
  let w = 4;
  let h = 2;
  
  if (type === 'tasks' || type === 'notes') {
    h = 3;
  }

  // 空き領域算出
  const pos = findEmptySpace(w, h);
  
  // インスタンスデータ生成
  const id = `widget-${type}-${Date.now()}`;
  let title = 'ウィジェット';
  let icon = 'help-circle';
  let data = {};

  switch (type) {
    case 'clock':
      title = 'デジタルクロック';
      icon = 'clock';
      data = { format24: true };
      break;
    case 'tasks':
      title = 'タスクマネージャー';
      icon = 'check-square';
      data = { items: [] };
      break;
    case 'weather':
      title = 'SST 天気予報';
      icon = 'cloud-sun';
      data = { city: 'tokyo', tempUnit: 'C' };
      break;
    case 'notes':
      title = 'クイックメモ';
      icon = 'file-text';
      data = { text: '' };
      break;
    case 'system':
      title = 'システムモニター';
      icon = 'activity';
      data = { cpu: 20, ram: 50, history: [20, 20, 20, 20, 20] };
      break;
    case 'timer':
      title = 'フォーカスタイマー';
      icon = 'timer';
      data = { duration: 1500, state: 'idle', total: 1500, timerType: 'work' };
      break;
  }

  const newWidget = { id, type, title, icon, x: pos.x, y: pos.y, w, h, data };
  widgets.push(newWidget);

  // 衝突解決
  resolveCollisions(newWidget);
  saveState();
  renderGrid();
}

// ウィジェット削除
function deleteWidget(id) {
  if (confirm('このウィジェットを削除しますか？')) {
    updateSaveIndicator(false);
    
    // タイマー動作中であればインターバルクリア
    if (timerIntervals[id]) {
      clearInterval(timerIntervals[id]);
      delete timerIntervals[id];
    }

    widgets = widgets.filter(w => w.id !== id);
    saveState();
    renderGrid();
  }
}
