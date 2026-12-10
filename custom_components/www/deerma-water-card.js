const DEERMA_PLATFORM = 'deerma_water';

const DEERMA_SHOW_DEFAULTS = {
  controls: true,
  stats: true,
  tds: true,
  filters: true,
  calendar: true,
  cost: true,
};

class DeermaWaterCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement('deerma-water-card-editor');
  }

  static getStubConfig() {
    return {
      title: '飞利浦水健康',
      price_per_liter: 0.1,
      show: { ...DEERMA_SHOW_DEFAULTS },
    };
  }

  setConfig(config) {
    this.config = config || {};
    if (!this.content) {
      const card = document.createElement('ha-card');
      this.content = document.createElement('div');
      this.content.style.padding = '16px';
      card.appendChild(this.content);
      this.appendChild(card);
      this._card = card;
    }
    this._card.header = this._title();
    this.updateCard();
  }

  set hass(hass) {
    this._hass = hass;
    this.updateCard();
  }

  get hass() {
    return this._hass;
  }

  _title() {
    return this.config.title || '飞利浦水健康';
  }

  _show(key) {
    const show = this.config.show || {};
    return show[key] === undefined ? DEERMA_SHOW_DEFAULTS[key] : !!show[key];
  }

  _registry() {
    const reg = (this._hass && this._hass.entities) || {};
    // Lovelace only ships the lightweight registry: ei/pl/di/en (no unique_id).
    return Object.values(reg)
      .map((e) => {
        const entityId = e.entity_id || e.ei || '';
        return {
          entity_id: entityId,
          domain: entityId.split('.')[0],
          device_id: e.device_id || e.di,
          platform: e.platform || e.pl,
          unique_id: e.unique_id || e.un || '',
          name: e.name || e.en || '',
          disabled: e.disabled_by || e.db,
          hidden: e.hidden_by || e.hb,
        };
      })
      .filter((e) => e.entity_id && e.platform === DEERMA_PLATFORM && !e.disabled && !e.hidden);
  }

  _detectDevice() {
    if (this.config.device) return this.config.device;
    const ents = this._registry();
    const total = ents.find((e) => e.name === '总用水量');
    return (total || ents[0] || {}).device_id || null;
  }

  _resolveEntities() {
    const device = this._detectDevice();
    const ents = this._registry().filter((e) => !device || e.device_id === device);
    const pick = (names, domain, suffix) => {
      for (const name of names) {
        const hit = ents.find((e) => e.domain === domain && e.name === name);
        if (hit) return hit.entity_id;
      }
      // 只在拿到完整注册表（含 unique_id）时作为兜底
      const hit = ents.find(
        (e) => e.domain === domain && suffix && e.unique_id && e.unique_id.endsWith(suffix)
      );
      return hit ? hit.entity_id : '';
    };
    const override = this.config.entities || {};
    return {
      device_id: device,
      total_water: override.total_water || pick(['总用水量'], 'sensor', '_total_water'),
      tap_water_tds: override.tap_water_tds || pick(['自来水TDS'], 'sensor', '_tap_water_tds'),
      purified_tds: override.purified_tds || pick(['净水TDS'], 'sensor', '_purified_tds'),
      aqp_filter_life:
        override.aqp_filter_life || pick(['AQP滤芯寿命'], 'sensor', '_aqp_filter_life'),
      pc5in1_filter_life:
        override.pc5in1_filter_life ||
        pick(['PC5IN1滤芯寿命'], 'sensor', '_pc5in1_filter_life'),
      status: override.status || pick(['设备状态'], 'sensor', '_status'),
      error_code: pick(['故障码'], 'sensor', '_error_code'),
      temperature: pick(['水温设置'], 'select', '_temperature'),
      water_volume: pick(['出水量设置'], 'select', '_water_volume'),
      quick55: pick(['一键55度'], 'button', '_quick_55'),
      ice_cube: pick(['冰块功能'], 'switch', '_icerefrigeratmode'),
      ice_water: pick(['冰水功能'], 'switch', '_refrigerationmode'),
      lock: pick(['童锁键'], 'switch', '_lockkeyset'),
      buzzer: pick(['蜂鸣声'], 'switch', '_touchbuzzerset'),
    };
  }

  _stateOf(entityId) {
    return entityId && this._hass ? this._hass.states[entityId] : undefined;
  }

  _num(entityId, fallback = 0) {
    const st = this._stateOf(entityId);
    if (!st || st.state === 'unavailable' || st.state === 'unknown' || st.state === '') {
      return fallback;
    }
    const v = parseFloat(st.state);
    return isNaN(v) ? fallback : v;
  }

  _controlHtml(entities) {
    const tempState = this._stateOf(entities.temperature);
    const volumeState = this._stateOf(entities.water_volume);
    const tempOptions = (tempState && tempState.attributes && tempState.attributes.options) || [];
    const volumeOptions =
      (volumeState && volumeState.attributes && volumeState.attributes.options) || [];
    const chip = (entity, option, active) =>
      `<button class="deerma-chip${active ? ' active' : ''}" data-select="${entity}" data-option="${option}">${option}</button>`;

    const tempChips = tempOptions.length
      ? tempOptions.map((o) => chip(entities.temperature, o, tempState.state === o)).join('')
      : '<span class="deerma-running">未找到水温实体</span>';
    const volumeChips = volumeOptions.length
      ? volumeOptions
          .map((o) => chip(entities.water_volume, o, volumeState.state === o))
          .join('')
      : '<span class="deerma-running">未找到水量实体</span>';

    const sw = (entity, label) => {
      if (!entity) return '';
      const st = this._stateOf(entity);
      const on = st && st.state === 'on';
      return `<button class="deerma-switch-btn${on ? ' on' : ''}" data-switch="${entity}">${label}</button>`;
    };
    const iceBtn = (entity, label) => {
      if (!entity) return '';
      const st = this._stateOf(entity);
      if (st && st.state === 'on') {
        return `<span class="deerma-running">${label}：运行中</span>`;
      }
      return `<button class="deerma-switch-btn" data-turn-on="${entity}">${label}：开启</button>`;
    };
    const quick = entities.quick55
      ? `<button class="deerma-switch-btn" data-button="${entities.quick55}">一键55℃</button>`
      : '';

    return `
      <div class="deerma-controls">
        <div class="deerma-control-title">快捷控制</div>
        <div class="deerma-control-group">
          <div class="deerma-control-label">水温</div>
          <div class="deerma-chips">${tempChips}</div>
        </div>
        <div class="deerma-control-group">
          <div class="deerma-control-label">出水量</div>
          <div class="deerma-chips">${volumeChips}</div>
        </div>
        <div class="deerma-switch-row">
          ${quick}
          ${iceBtn(entities.ice_cube, '冰块')}
          ${iceBtn(entities.ice_water, '冰水')}
          ${sw(entities.lock, '童锁')}
          ${sw(entities.buzzer, '蜂鸣')}
        </div>
      </div>`;
  }

  async updateCard() {
    if (!this.config || !this.hass) return;

    const entities = this._resolveEntities();
    const device =
      entities.device_id && this._hass.devices ? this._hass.devices[entities.device_id] : null;
    if (!this.config.title && device && device.name) {
      this._card.header = device.name;
    }

    const totalWater = this._num(entities.total_water, 0);
    const tapWaterTds = this._num(entities.tap_water_tds, 0);
    const purifiedTds = this._num(entities.purified_tds, 0);
    const aqpFilterLife = this._num(entities.aqp_filter_life, 0);
    const pc5in1FilterLife = this._num(entities.pc5in1_filter_life, 0);

    const totalState = this._stateOf(entities.total_water);
    const attrs = (totalState && totalState.attributes) || {};
    const waterData = attrs.water_data || {};
    const dailyData = waterData.daily || attrs.daily_data || [];
    const monthlyData = waterData.monthly || attrs.monthly_data || [];

    const today = new Date().toISOString().split('T')[0];
    const todayData = dailyData.find((d) => d.date === today) || { water: 0, tds: 0 };
    const thisMonth = new Date().toISOString().slice(0, 7);
    const thisMonthData = monthlyData.find((d) => d.date === thisMonth) || { water: 0, tds: 0 };
    const lastMonth = new Date(new Date().setMonth(new Date().getMonth() - 1))
      .toISOString()
      .slice(0, 7);
    const lastMonthData = monthlyData.find((d) => d.date === lastMonth) || { water: 0, tds: 0 };
    const thisYear = new Date().getFullYear().toString();
    const thisYearData = monthlyData
      .filter((d) => d.date.startsWith(thisYear))
      .reduce((sum, d) => sum + (d.water || 0), 0);

    const pricePerLiter = this.config.price_per_liter || 0.1;
    const showCost = this._show('cost');
    const costLine = (v) =>
      showCost ? `<div class="deerma-stat-cost">¥ ${v.toFixed(2)}</div>` : '';

    const todayCost = (todayData.water || 0) * pricePerLiter;
    const thisMonthCost = (thisMonthData.water || 0) * pricePerLiter;
    const lastMonthCost = (lastMonthData.water || 0) * pricePerLiter;
    const thisYearCost = thisYearData * pricePerLiter;

    const hasTds = !!(entities.tap_water_tds || entities.purified_tds);
    const hasFilters = !!(entities.aqp_filter_life || entities.pc5in1_filter_life);
    const filterAvg = (aqpFilterLife + pc5in1FilterLife) / 2;

    this.content.innerHTML = `
      <style>

        .deerma-card {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        }
        .deerma-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
          padding-bottom: 15px;
          border-bottom: 2px solid #e0e0e0;
        }
        .deerma-logo {
          font-size: 18px;
          font-weight: bold;
          color: #1976d2;
        }
        .deerma-time {
          font-size: 12px;
          color: #666;
        }
        .deerma-balance {
          text-align: center;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 20px;
          border-radius: 12px;
          margin-bottom: 20px;
        }
        .deerma-balance-value {
          font-size: 32px;
          font-weight: bold;
          margin: 10px 0;
        }
        .deerma-balance-label {
          font-size: 14px;
          opacity: 0.9;
        }
        .deerma-stats {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 15px;
          margin-bottom: 20px;
        }
        .deerma-stat-card {
          background: #f5f5f5;
          border-radius: 8px;
          padding: 15px;
          position: relative;
          overflow: hidden;
        }
        .deerma-stat-label {
          font-size: 12px;
          color: #666;
          margin-bottom: 8px;
        }
        .deerma-stat-value {
          font-size: 20px;
          font-weight: bold;
          color: #333;
          margin-bottom: 5px;
        }
        .deerma-stat-cost {
          font-size: 14px;
          color: #1976d2;
        }
        .deerma-progress {
          height: 4px;
          background: #e0e0e0;
          border-radius: 2px;
          margin-top: 10px;
          overflow: hidden;
        }
        .deerma-progress-bar {
          height: 100%;
          background: linear-gradient(90deg, #4caf50 0%, #8bc34a 100%);
          border-radius: 2px;
          transition: width 0.3s ease;
        }
        .deerma-tds-section {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 15px;
          margin-bottom: 20px;
        }
        .deerma-tds-card {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border-radius: 8px;
          padding: 15px;
          text-align: center;
        }
        .deerma-tds-label {
          font-size: 12px;
          opacity: 0.9;
          margin-bottom: 8px;
        }
        .deerma-tds-value {
          font-size: 28px;
          font-weight: bold;
        }
        .deerma-filter-section {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 15px;
          margin-bottom: 20px;
        }
        .deerma-filter-card {
          background: #fff;
          border: 2px solid #e0e0e0;
          border-radius: 8px;
          padding: 15px;
        }
        .deerma-filter-label {
          font-size: 12px;
          color: #666;
          margin-bottom: 8px;
        }
        .deerma-filter-value {
          font-size: 24px;
          font-weight: bold;
          color: #4caf50;
        }
        .deerma-filter-progress {
          height: 8px;
          background: #e0e0e0;
          border-radius: 4px;
          margin-top: 10px;
          overflow: hidden;
        }
        .deerma-filter-progress-bar {
          height: 100%;
          background: linear-gradient(90deg, #4caf50 0%, #ff9800 50%, #f44336 100%);
          border-radius: 4px;
          transition: width 0.3s ease;
        }
        .deerma-calendar {
          background: #fff;
          border-radius: 8px;
          padding: 15px;
          margin-top: 20px;
        }
        .deerma-calendar-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 15px;
        }
        .deerma-calendar-nav {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .deerma-calendar-nav button {
          background: #1976d2;
          color: white;
          border: none;
          border-radius: 4px;
          padding: 5px 10px;
          cursor: pointer;
        }
        .deerma-calendar-grid {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 5px;
        }
        .deerma-calendar-day {
          aspect-ratio: 1;
          border: 1px solid #e0e0e0;
          border-radius: 4px;
          padding: 5px;
          text-align: center;
          font-size: 11px;
          position: relative;
        }
        .deerma-calendar-day-number {
          font-weight: bold;
          margin-bottom: 2px;
        }
        .deerma-calendar-day-water {
          color: #1976d2;
          font-size: 10px;
        }
        .deerma-calendar-day-cost {
          color: #666;
          font-size: 9px;
        }
        .deerma-calendar-day-header {
          text-align: center;
          font-weight: bold;
          padding: 5px;
          font-size: 12px;
        }
      

        .deerma-controls { margin-bottom: 20px; padding: 15px; background: #f5f5f5; border-radius: 8px; }
        .deerma-control-title { font-size: 14px; font-weight: bold; color: #333; margin-bottom: 10px; }
        .deerma-control-group { margin-bottom: 12px; }
        .deerma-control-label { font-size: 12px; color: #666; margin-bottom: 6px; }
        .deerma-chips { display: flex; flex-wrap: wrap; gap: 8px; }
        .deerma-chip { border: 1px solid #1976d2; background: #fff; color: #1976d2; border-radius: 16px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
        .deerma-chip.active { background: #1976d2; color: #fff; }
        .deerma-switch-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
        .deerma-switch-btn { border: 1px solid #e0e0e0; background: #fff; color: #333; border-radius: 16px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
        .deerma-switch-btn.on { background: #1976d2; color: #fff; border-color: #1976d2; }
        .deerma-running { font-size: 12px; color: #4caf50; }

      </style>
      <div class="deerma-card">
        <div class="deerma-header">
          <div class="deerma-logo">${this._title()}</div>
          <div class="deerma-time">
            <div>${new Date().toLocaleString('zh-CN')}</div>
            <div>数据日期: ${today}</div>
          </div>
        </div>

        ${this._show('controls') ? this._controlHtml(entities) : ''}

        ${
          this._show('stats')
            ? `
        <div class="deerma-balance">
          <div class="deerma-balance-value">${totalWater.toFixed(2)} 升</div>
          <div class="deerma-balance-label">累计总用水量</div>
          ${
            hasFilters && this._show('filters')
              ? `<div style="margin-top: 10px; font-size: 14px;">预估剩余: ${Math.max(0, Math.floor(filterAvg / 10))} 天</div>`
              : ''
          }
        </div>

        <div class="deerma-stats">
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">今日用水</div>
            <div class="deerma-stat-value">${todayData.water.toFixed(2)} 升</div>
            ${costLine(todayCost)}
            <div class="deerma-progress"><div class="deerma-progress-bar" style="width: ${Math.min(100, (todayData.water / 20) * 100)}%"></div></div>
          </div>
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">本月用水</div>
            <div class="deerma-stat-value">${thisMonthData.water.toFixed(2)} 升</div>
            ${costLine(thisMonthCost)}
            <div class="deerma-progress"><div class="deerma-progress-bar" style="width: ${Math.min(100, (thisMonthData.water / 500) * 100)}%"></div></div>
          </div>
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">上月用水</div>
            <div class="deerma-stat-value">${lastMonthData.water.toFixed(2)} 升</div>
            ${costLine(lastMonthCost)}
            <div class="deerma-progress"><div class="deerma-progress-bar" style="width: ${Math.min(100, (lastMonthData.water / 500) * 100)}%"></div></div>
          </div>
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">本年用水</div>
            <div class="deerma-stat-value">${thisYearData.toFixed(2)} 升</div>
            ${costLine(thisYearCost)}
            <div class="deerma-progress"><div class="deerma-progress-bar" style="width: ${Math.min(100, (thisYearData / 6000) * 100)}%"></div></div>
          </div>
        </div>`
            : ''
        }

        ${
          this._show('tds') && hasTds
            ? `
        <div class="deerma-tds-section">
          <div class="deerma-tds-card">
            <div class="deerma-tds-label">自来水TDS</div>
            <div class="deerma-tds-value">${tapWaterTds.toFixed(1)} ppm</div>
          </div>
          <div class="deerma-tds-card">
            <div class="deerma-tds-label">净水TDS</div>
            <div class="deerma-tds-value">${purifiedTds.toFixed(1)} ppm</div>
          </div>
        </div>`
            : ''
        }

        ${
          this._show('filters') && hasFilters
            ? `
        <div class="deerma-filter-section">
          ${
            entities.aqp_filter_life
              ? `
          <div class="deerma-filter-card">
            <div class="deerma-filter-label">AQP滤芯寿命</div>
            <div class="deerma-filter-value">${aqpFilterLife.toFixed(0)}%</div>
            <div class="deerma-filter-progress"><div class="deerma-filter-progress-bar" style="width: ${aqpFilterLife}%"></div></div>
          </div>`
              : ''
          }
          ${
            entities.pc5in1_filter_life
              ? `
          <div class="deerma-filter-card">
            <div class="deerma-filter-label">PC5IN1滤芯寿命</div>
            <div class="deerma-filter-value">${pc5in1FilterLife.toFixed(0)}%</div>
            <div class="deerma-filter-progress"><div class="deerma-filter-progress-bar" style="width: ${pc5in1FilterLife}%"></div></div>
          </div>`
              : ''
          }
        </div>`
            : ''
        }

        ${
          this._show('calendar')
            ? `
        <div class="deerma-calendar">
          <div class="deerma-calendar-header">
            <div class="deerma-calendar-nav">
              <button data-prev-month>‹</button>
              <span>${this._monthLabel()}</span>
              <button data-next-month>›</button>
            </div>
          </div>
          <div class="deerma-calendar-grid">
            ${['一', '二', '三', '四', '五', '六', '日'].map((d) => `<div class="deerma-calendar-day-header">${d}</div>`).join('')}
            ${this._generateCalendarDays(dailyData, pricePerLiter, showCost)}
          </div>
          <div style="margin-top: 15px; text-align: center; font-size: 14px;">
            <div>月水量: ${thisMonthData.water.toFixed(2)} 升</div>
            ${showCost ? `<div>月费用: ¥ ${thisMonthCost.toFixed(2)}</div>` : ''}
          </div>
        </div>`
            : ''
        }
      </div>
    `;

    this._bindActions();
  }

  _monthDate() {
    const now = new Date();
    const offset = this._monthOffset || 0;
    return new Date(now.getFullYear(), now.getMonth() + offset, 1);
  }

  _monthLabel() {
    return this._monthDate().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' });
  }

  _bindActions() {
    const hass = this._hass;
    this.content.querySelectorAll('button[data-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hass.callService('select', 'select_option', {
          entity_id: btn.dataset.select,
          option: btn.dataset.option,
        });
      });
    });
    this.content.querySelectorAll('button[data-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hass.callService('switch', 'toggle', { entity_id: btn.dataset.switch });
      });
    });
    this.content.querySelectorAll('button[data-turn-on]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hass.callService('switch', 'turn_on', { entity_id: btn.dataset.turnOn });
      });
    });
    this.content.querySelectorAll('button[data-button]').forEach((btn) => {
      btn.addEventListener('click', () => {
        hass.callService('button', 'press', { entity_id: btn.dataset.button });
      });
    });
    const prev = this.content.querySelector('button[data-prev-month]');
    const next = this.content.querySelector('button[data-next-month]');
    if (prev) {
      prev.addEventListener('click', () => {
        this._monthOffset = (this._monthOffset || 0) - 1;
        this.updateCard();
      });
    }
    if (next) {
      next.addEventListener('click', () => {
        this._monthOffset = (this._monthOffset || 0) + 1;
        this.updateCard();
      });
    }
  }

  _generateCalendarDays(dailyData, pricePerLiter, showCost) {
    const base = this._monthDate();
    const year = base.getFullYear();
    const month = base.getMonth();
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7;

    let html = '';
    for (let i = 0; i < startingDayOfWeek; i++) {
      html += '<div class="deerma-calendar-day"></div>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayData = dailyData.find((d) => d.date === dateStr) || { water: 0, tds: 0 };
      const cost = (dayData.water || 0) * pricePerLiter;
      html += `
        <div class="deerma-calendar-day">
          <div class="deerma-calendar-day-number">${day}</div>
          ${
            dayData.water > 0
              ? `<div class="deerma-calendar-day-water">${dayData.water.toFixed(1)}升</div>${showCost ? `<div class="deerma-calendar-day-cost">¥${cost.toFixed(2)}</div>` : ''}`
              : ''
          }
        </div>`;
    }
    return html;
  }

  getCardSize() {
    return 6;
  }
}

class DeermaWaterCardEditor extends HTMLElement {
  constructor() {
    super();
    this._built = false;
    this._config = {};
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    this.querySelectorAll('ha-entity-picker, ha-selector').forEach((el) => {
      el.hass = hass;
    });
  }

  get hass() {
    return this._hass;
  }

  setConfig(config) {
    this._config = config || {};
    if (!this._built) this._build();
    this._sync();
  }

  connectedCallback() {
    if (!this._built) this._build();
  }

  _build() {
    if (this._built) return;
    this._built = true;
    this.innerHTML = `
      <style>
        .deerma-editor { display: flex; flex-direction: column; gap: 14px; padding: 4px; }
        .deerma-editor .section-title { font-size: 14px; font-weight: 500; color: var(--secondary-text-color); margin-top: 6px; }
        .deerma-editor .switches { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; }
        .deerma-editor .switch-row { display: flex; align-items: center; gap: 8px; font-size: 14px; }
        .deerma-editor details { margin-top: 8px; }
        .deerma-editor summary { cursor: pointer; font-size: 14px; color: var(--secondary-text-color); }
        .deerma-editor ha-textfield, .deerma-editor ha-selector, .deerma-editor ha-entity-picker { display: block; width: 100%; }
      </style>
      <div class="deerma-editor">
        <ha-textfield id="cfg-title" label="标题"></ha-textfield>
        <ha-textfield id="cfg-price" label="水价（元/升）" type="number" step="0.01"></ha-textfield>
        <div class="section-title">设备（留空自动识别）</div>
        <ha-selector id="cfg-device"></ha-selector>
        <div class="section-title">显示项</div>
        <div class="switches">
          ${[
            ['show-controls', '控制面板'],
            ['show-stats', '用水统计'],
            ['show-tds', 'TDS'],
            ['show-filters', '滤芯寿命'],
            ['show-calendar', '用水日历'],
            ['show-cost', '费用'],
          ]
            .map(
              ([id, label]) =>
                `<label class="switch-row"><ha-switch id="${id}"></ha-switch>${label}</label>`
            )
            .join('')}
        </div>
        <details>
          <summary>高级：手动指定实体</summary>
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px;">
            <ha-entity-picker id="ent-total" label="总用水量"></ha-entity-picker>
            <ha-entity-picker id="ent-tap" label="自来水 TDS"></ha-entity-picker>
            <ha-entity-picker id="ent-purified" label="净水 TDS"></ha-entity-picker>
            <ha-entity-picker id="ent-aqp" label="AQP 滤芯寿命"></ha-entity-picker>
            <ha-entity-picker id="ent-pc5" label="PC5IN1 滤芯寿命"></ha-entity-picker>
          </div>
        </details>
      </div>
    `;
    const selector = this.querySelector('#cfg-device');
    if (selector) selector.selector = { device: { integration: 'deerma_water' } };
    this.querySelectorAll('ha-entity-picker').forEach((el) => {
      el.includeDomains = ['sensor'];
      if (this._hass) el.hass = this._hass;
    });
    this.querySelectorAll('ha-textfield, ha-entity-picker, ha-selector').forEach((el) => {
      el.addEventListener('value-changed', () => this._changed());
      el.addEventListener('change', () => this._changed());
    });
    this.querySelectorAll('ha-switch').forEach((el) => {
      el.addEventListener('change', () => this._changed());
    });
    this._sync();
  }

  _value(id) {
    const el = this.querySelector('#' + id);
    return el ? el.value || '' : '';
  }

  _checked(id) {
    const el = this.querySelector('#' + id);
    return !!(el && el.checked);
  }

  _sync() {
    if (!this._config) return;
    const entities = this._config.entities || {};
    const show = this._config.show || {};
    const set = (id, val) => {
      const el = this.querySelector('#' + id);
      if (el) el.value = val === undefined || val === null ? '' : String(val);
    };
    set('cfg-title', this._config.title);
    set('cfg-price', this._config.price_per_liter);
    set('cfg-device', this._config.device);
    set('ent-total', entities.total_water);
    set('ent-tap', entities.tap_water_tds);
    set('ent-purified', entities.purified_tds);
    set('ent-aqp', entities.aqp_filter_life);
    set('ent-pc5', entities.pc5in1_filter_life);
    const flags = {
      'show-controls': 'controls',
      'show-stats': 'stats',
      'show-tds': 'tds',
      'show-filters': 'filters',
      'show-calendar': 'calendar',
      'show-cost': 'cost',
    };
    Object.entries(flags).forEach(([id, key]) => {
      const el = this.querySelector('#' + id);
      if (el) el.checked = show[key] === undefined ? DEERMA_SHOW_DEFAULTS[key] : !!show[key];
    });
  }

  _changed() {
    const price = parseFloat(this._value('cfg-price'));
    const entities = {
      total_water: this._value('ent-total'),
      tap_water_tds: this._value('ent-tap'),
      purified_tds: this._value('ent-purified'),
      aqp_filter_life: this._value('ent-aqp'),
      pc5in1_filter_life: this._value('ent-pc5'),
    };
    const config = {
      ...this._config,
      title: this._value('cfg-title'),
      price_per_liter: isNaN(price) ? 0.1 : price,
      show: {
        controls: this._checked('show-controls'),
        stats: this._checked('show-stats'),
        tds: this._checked('show-tds'),
        filters: this._checked('show-filters'),
        calendar: this._checked('show-calendar'),
        cost: this._checked('show-cost'),
      },
    };
    const device = this._value('cfg-device');
    if (device) config.device = device;
    else delete config.device;
    const cleaned = Object.fromEntries(Object.entries(entities).filter(([, v]) => v));
    if (Object.keys(cleaned).length) config.entities = cleaned;
    else delete config.entities;

    this._config = config;
    this.dispatchEvent(
      new CustomEvent('config-changed', {
        detail: { config },
        bubbles: true,
        composed: true,
      })
    );
  }
}

if (!customElements.get('deerma-water-card-editor')) {
  customElements.define('deerma-water-card-editor', DeermaWaterCardEditor);
}
if (!customElements.get('deerma-water-card')) {
  customElements.define('deerma-water-card', DeermaWaterCard);
}