class DeermaWaterCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement('deerma-water-card-editor');
  }

  static getStubConfig(hass) {
    const find = (name) => {
      if (!hass || !hass.states) return '';
      const hit = Object.entries(hass.states).find(([id, st]) =>
        id.startsWith('sensor.') &&
        (st.attributes && st.attributes.friendly_name || '').includes(name));
      return hit ? hit[0] : '';
    };
    return {
      title: '飞利浦水健康',
      price_per_liter: 0.1,
      entities: {
        total_water: find('总用水量'),
        tap_water_tds: find('自来水TDS'),
        purified_tds: find('净水TDS'),
        aqp_filter_life: find('AQP滤芯寿命'),
        pc5in1_filter_life: find('PC5IN1滤芯寿命'),
      },
    };
  }

  setConfig(config) {
    this.config = config;
    if (!this.content) {
      const card = document.createElement('ha-card');
      this.content = document.createElement('div');
      this.content.style.padding = '16px';
      card.appendChild(this.content);
      this.appendChild(card);
      this._card = card;
    }
    if (this._card) {
      this._card.header = this.config.title || '飞利浦水健康';
    }
    this.updateCard();
  }

  async updateCard() {
    if (!this.config || !this.hass) {
      return;
    }

    const deviceId = this.config.device_id;
    const entities = this.config.entities || {};
    
    // 获取实体状态
    const getState = (entityId) => {
      if (!entityId) return null;
      const state = this.hass.states[entityId];
      return state ? parseFloat(state.state) || 0 : 0;
    };

    const getStateStr = (entityId) => {
      if (!entityId) return '未知';
      const state = this.hass.states[entityId];
      return state ? state.state : '未知';
    };

    // 获取实体属性
    const getAttr = (entityId, attr) => {
      if (!entityId) return null;
      const state = this.hass.states[entityId];
      return state && state.attributes ? state.attributes[attr] : null;
    };

    // 计算统计数据
    const totalWater = getState(entities.total_water) || 0;
    const tapWaterTds = getState(entities.tap_water_tds) || 0;
    const purifiedTds = getState(entities.purified_tds) || 0;
    const aqpFilterLife = getState(entities.aqp_filter_life) || 0;
    const pc5in1FilterLife = getState(entities.pc5in1_filter_life) || 0;
    
    // 获取用水数据
    const waterData = getAttr(entities.total_water, 'water_data') || {};
    const dailyData = waterData.daily || getAttr(entities.total_water, 'daily_data') || [];
    const weeklyData = waterData.weekly || getAttr(entities.total_water, 'weekly_data') || [];
    const monthlyData = waterData.monthly || getAttr(entities.total_water, 'monthly_data') || [];
    const totalData = waterData.total || {};

    // 计算今日、本月、上月、本年用水
    const today = new Date().toISOString().split('T')[0];
    const todayData = dailyData.find(d => d.date === today) || { water: 0, tds: 0 };
    const thisMonth = new Date().toISOString().slice(0, 7);
    const thisMonthData = monthlyData.find(d => d.date === thisMonth) || { water: 0, tds: 0 };
    const lastMonth = new Date(new Date().setMonth(new Date().getMonth() - 1)).toISOString().slice(0, 7);
    const lastMonthData = monthlyData.find(d => d.date === lastMonth) || { water: 0, tds: 0 };
    const thisYear = new Date().getFullYear().toString();
    const thisYearData = monthlyData.filter(d => d.date.startsWith(thisYear))
      .reduce((sum, d) => sum + (d.water || 0), 0);

    // 计算费用（假设每升0.1元，可根据实际情况调整）
    const pricePerLiter = this.config.price_per_liter || 0.1;
    const todayCost = (todayData.water || 0) * pricePerLiter;
    const thisMonthCost = (thisMonthData.water || 0) * pricePerLiter;
    const lastMonthCost = (lastMonthData.water || 0) * pricePerLiter;
    const thisYearCost = thisYearData * pricePerLiter;

    // 构建HTML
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
      </style>
      <div class="deerma-card">
        <div class="deerma-header">
          <div class="deerma-logo">飞利浦水健康</div>
          <div class="deerma-time">
            <div>${new Date().toLocaleString('zh-CN')}</div>
            <div>数据日期: ${today}</div>
          </div>
        </div>
        
        <div class="deerma-balance">
          <div class="deerma-balance-value">${totalWater.toFixed(2)} 升</div>
          <div class="deerma-balance-label">累计总用水量</div>
          <div style="margin-top: 10px; font-size: 14px;">
            预估剩余: ${Math.max(0, Math.floor((aqpFilterLife + pc5in1FilterLife) / 2 / 10))} 天
          </div>
        </div>

        <div class="deerma-stats">
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">今日用水</div>
            <div class="deerma-stat-value">${todayData.water.toFixed(2)} 升</div>
            <div class="deerma-stat-cost">¥ ${todayCost.toFixed(2)}</div>
            <div class="deerma-progress">
              <div class="deerma-progress-bar" style="width: ${Math.min(100, (todayData.water / 20) * 100)}%"></div>
            </div>
          </div>
          
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">本月用水</div>
            <div class="deerma-stat-value">${thisMonthData.water.toFixed(2)} 升</div>
            <div class="deerma-stat-cost">¥ ${thisMonthCost.toFixed(2)}</div>
            <div class="deerma-progress">
              <div class="deerma-progress-bar" style="width: ${Math.min(100, (thisMonthData.water / 500) * 100)}%"></div>
            </div>
          </div>
          
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">上月用水</div>
            <div class="deerma-stat-value">${lastMonthData.water.toFixed(2)} 升</div>
            <div class="deerma-stat-cost">¥ ${lastMonthCost.toFixed(2)}</div>
            <div class="deerma-progress">
              <div class="deerma-progress-bar" style="width: ${Math.min(100, (lastMonthData.water / 500) * 100)}%"></div>
            </div>
          </div>
          
          <div class="deerma-stat-card">
            <div class="deerma-stat-label">本年用水</div>
            <div class="deerma-stat-value">${thisYearData.toFixed(2)} 升</div>
            <div class="deerma-stat-cost">¥ ${thisYearCost.toFixed(2)}</div>
            <div class="deerma-progress">
              <div class="deerma-progress-bar" style="width: ${Math.min(100, (thisYearData / 6000) * 100)}%"></div>
            </div>
          </div>
        </div>

        <div class="deerma-tds-section">
          <div class="deerma-tds-card">
            <div class="deerma-tds-label">自来水TDS</div>
            <div class="deerma-tds-value">${tapWaterTds.toFixed(1)} ppm</div>
          </div>
          <div class="deerma-tds-card">
            <div class="deerma-tds-label">净水TDS</div>
            <div class="deerma-tds-value">${purifiedTds.toFixed(1)} ppm</div>
          </div>
        </div>

        <div class="deerma-filter-section">
          <div class="deerma-filter-card">
            <div class="deerma-filter-label">AQP滤芯寿命</div>
            <div class="deerma-filter-value">${aqpFilterLife.toFixed(0)}%</div>
            <div class="deerma-filter-progress">
              <div class="deerma-filter-progress-bar" style="width: ${aqpFilterLife}%"></div>
            </div>
          </div>
          <div class="deerma-filter-card">
            <div class="deerma-filter-label">PC5IN1滤芯寿命</div>
            <div class="deerma-filter-value">${pc5in1FilterLife.toFixed(0)}%</div>
            <div class="deerma-filter-progress">
              <div class="deerma-filter-progress-bar" style="width: ${pc5in1FilterLife}%"></div>
            </div>
          </div>
        </div>

        <div class="deerma-calendar">
          <div class="deerma-calendar-header">
            <div class="deerma-calendar-nav">
              <button onclick="this.dispatchEvent(new CustomEvent('prev-month'))">‹</button>
              <span>${new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}</span>
              <button onclick="this.dispatchEvent(new CustomEvent('next-month'))">›</button>
            </div>
          </div>
          <div class="deerma-calendar-grid">
            ${['一', '二', '三', '四', '五', '六', '日'].map(day => 
              `<div class="deerma-calendar-day-header">${day}</div>`
            ).join('')}
            ${this.generateCalendarDays(dailyData)}
          </div>
          <div style="margin-top: 15px; text-align: center; font-size: 14px;">
            <div>月水量: ${thisMonthData.water.toFixed(2)} 升</div>
            <div>月费用: ¥ ${thisMonthCost.toFixed(2)}</div>
          </div>
        </div>
      </div>
    `;
  }

  generateCalendarDays(dailyData) {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = (firstDay.getDay() + 6) % 7; // 周一为0

    let html = '';
    
    // 填充月初空白
    for (let i = 0; i < startingDayOfWeek; i++) {
      html += '<div class="deerma-calendar-day"></div>';
    }

    // 生成日期
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayData = dailyData.find(d => d.date === dateStr) || { water: 0, tds: 0 };
      const cost = (dayData.water || 0) * (this.config.price_per_liter || 0.1);
      
      html += `
        <div class="deerma-calendar-day">
          <div class="deerma-calendar-day-number">${day}</div>
          ${dayData.water > 0 ? `
            <div class="deerma-calendar-day-water">${dayData.water.toFixed(1)}升</div>
            <div class="deerma-calendar-day-cost">¥${cost.toFixed(2)}</div>
          ` : ''}
        </div>
      `;
    }

    return html;
  }

  set hass(hass) {
    this._hass = hass;
    this.updateCard();
  }

  get hass() {
    return this._hass;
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
    this.querySelectorAll('ha-entity-picker').forEach((el) => { el.hass = hass; });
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
        .deerma-editor { display: flex; flex-direction: column; gap: 16px; padding: 4px; }
        .deerma-editor ha-textfield { display: block; width: 100%; }
        .deerma-editor .section-title { font-size: 14px; font-weight: 500; color: var(--secondary-text-color); margin-top: 8px; }
      </style>
      <div class="deerma-editor">
        <ha-textfield id="cfg-title" label="标题"></ha-textfield>
        <ha-textfield id="cfg-price" label="水价（元/升）" type="number" step="0.01"></ha-textfield>
        <div class="section-title">实体</div>
        <ha-entity-picker id="ent-total" label="总用水量传感器"></ha-entity-picker>
        <ha-entity-picker id="ent-tap" label="自来水 TDS 传感器"></ha-entity-picker>
        <ha-entity-picker id="ent-purified" label="净水 TDS 传感器"></ha-entity-picker>
        <ha-entity-picker id="ent-aqp" label="AQP 滤芯寿命传感器"></ha-entity-picker>
        <ha-entity-picker id="ent-pc5" label="PC5IN1 滤芯寿命传感器"></ha-entity-picker>
      </div>
    `;
    this.querySelectorAll('ha-entity-picker').forEach((el) => {
      el.includeDomains = ['sensor'];
      if (this._hass) el.hass = this._hass;
    });
    this.querySelectorAll('ha-textfield, ha-entity-picker').forEach((el) => {
      el.addEventListener('value-changed', () => this._changed());
      el.addEventListener('change', () => this._changed());
    });
    this._sync();
  }

  _value(id) {
    const el = this.querySelector('#' + id);
    return el ? (el.value || '') : '';
  }

  _sync() {
    if (!this._config) return;
    const entities = this._config.entities || {};
    const set = (id, val) => {
      const el = this.querySelector('#' + id);
      if (el) el.value = val === undefined || val === null ? '' : String(val);
    };
    set('cfg-title', this._config.title);
    set('cfg-price', this._config.price_per_liter);
    set('ent-total', entities.total_water);
    set('ent-tap', entities.tap_water_tds);
    set('ent-purified', entities.purified_tds);
    set('ent-aqp', entities.aqp_filter_life);
    set('ent-pc5', entities.pc5in1_filter_life);
  }

  _changed() {
    const price = parseFloat(this._value('cfg-price'));
    const config = {
      ...this._config,
      title: this._value('cfg-title'),
      price_per_liter: isNaN(price) ? 0.1 : price,
      entities: {
        total_water: this._value('ent-total'),
        tap_water_tds: this._value('ent-tap'),
        purified_tds: this._value('ent-purified'),
        aqp_filter_life: this._value('ent-aqp'),
        pc5in1_filter_life: this._value('ent-pc5'),
      },
    };
    this._config = config;
    this.dispatchEvent(new CustomEvent('config-changed', {
      detail: { config },
      bubbles: true,
      composed: true,
    }));
  }
}

if (!customElements.get('deerma-water-card-editor')) {
  customElements.define('deerma-water-card-editor', DeermaWaterCardEditor);
}

if (!customElements.get('deerma-water-card')) {
  customElements.define('deerma-water-card', DeermaWaterCard);
}
