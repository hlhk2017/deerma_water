# 飞利浦水健康卡片使用说明

## 自动注册

配置集成后，卡片资源会自动注册到 Lovelace。如果使用 YAML 模式，需要手动添加资源。

## 手动添加资源（YAML 模式）

如果使用 YAML 模式配置 Lovelace，需要在 `configuration.yaml` 中添加：

```yaml
lovelace:
  resources:
    - url: /deerma-water-card.js
      type: module
```

然后重启 Home Assistant。

## 可视化配置（推荐）

新版卡片支持 Lovelace 界面编辑器，不需要手写 YAML：

1. 仪表盘右上角「编辑」→「添加卡片」；
2. 选择「飞利浦水健康」卡片（或搜索 `custom:deerma-water-card`）；
3. 在右侧编辑面板里填写：
   - **标题**：卡片表头文字；
   - **水价（元/升）**：用于费用估算，默认 0.1；
   - **实体**：总用水量、自来水 TDS、净水 TDS、AQP 滤芯寿命、PC5IN1 滤芯寿命，均可用实体选择器挑选。
4. 新增卡片时会自动按实体中文名（例如「总用水量」「净水TDS」）匹配当前设备的传感器，选择对应设备后直接保存即可。

编辑面板里的实体选择器只列出 `sensor` 域实体；如果某个传感器不存在（例如净饮机没有自来水 TDS），留空即可，卡片对应区块显示 0。

## 卡片配置（YAML 方式）

### 基本配置

在 Lovelace 仪表盘中添加以下卡片配置：

```yaml
type: custom:deerma-water-card
title: 飞利浦水健康
device_id: YOUR_DEVICE_ID
price_per_liter: 0.1
entities:
  total_water: sensor.YOUR_DEVICE_ID_total_water
  tap_water_tds: sensor.YOUR_DEVICE_ID_tap_water_tds
  purified_tds: sensor.YOUR_DEVICE_ID_purified_tds
  aqp_filter_life: sensor.YOUR_DEVICE_ID_aqp_filter_life
  pc5in1_filter_life: sensor.YOUR_DEVICE_ID_pc5in1_filter_life
```

### 配置参数说明

- **type** (必需): `custom:deerma-water-card`
- **title** (可选): 卡片标题，默认为"飞利浦水健康"
- **device_id** (必需): 设备ID，可以从实体ID中获取
- **price_per_liter** (可选): 每升水的价格（元），用于计算费用，默认为 0.1
- **entities** (必需): 实体映射
  - **total_water**: 总用水量传感器实体ID
  - **tap_water_tds**: 自来水TDS传感器实体ID
  - **purified_tds**: 净水TDS传感器实体ID
  - **aqp_filter_life**: AQP滤芯寿命传感器实体ID
  - **pc5in1_filter_life**: PC5IN1滤芯寿命传感器实体ID

### 完整示例

```yaml
type: vertical-stack
cards:
  - type: custom:deerma-water-card
    title: 飞利浦水健康
    device_id: 63159e1df24c87fe6089fbb032fafae8
    price_per_liter: 0.1
    entities:
      total_water: sensor.63159e1df24c87fe6089fbb032fafae8_total_water
      tap_water_tds: sensor.63159e1df24c87fe6089fbb032fafae8_tap_water_tds
      purified_tds: sensor.63159e1df24c87fe6089fbb032fafae8_purified_tds
      aqp_filter_life: sensor.63159e1df24c87fe6089fbb032fafae8_aqp_filter_life
      pc5in1_filter_life: sensor.63159e1df24c87fe6089fbb032fafae8_pc5in1_filter_life
  
  - type: entities
    title: 控制
    entities:
      - select.63159e1df24c87fe6089fbb032fafae8_temperature
      - select.63159e1df24c87fe6089fbb032fafae8_water_volume
      - button.63159e1df24c87fe6089fbb032fafae8_quick_55
```

## 卡片功能

### 显示内容

1. **顶部信息**
   - 累计总用水量
   - 预估剩余天数（基于滤芯寿命）

2. **统计卡片**
   - 今日用水量和费用
   - 本月用水量和费用
   - 上月用水量和费用
   - 本年用水量和费用

3. **TDS值显示**
   - 自来水TDS值
   - 净水TDS值

4. **滤芯寿命**
   - AQP滤芯寿命（带进度条）
   - PC5IN1滤芯寿命（带进度条）

5. **日历视图**
   - 显示每日用水量和费用
   - 支持月份导航
   - 底部显示月总用水量和费用

## 通过UI配置

1. 进入 **设置** -> **设备与服务** -> **飞利浦水健康**
2. 点击配置项
3. 在配置界面中，可以查看自动生成的卡片配置
4. 复制配置到 Lovelace 仪表盘

## 故障排除

### 卡片不显示
- 确认资源已正确注册（检查 Lovelace 资源列表）
- 确认实体ID正确
- 查看浏览器控制台是否有错误

### 数据显示不正确
- 确认所有实体都已正确配置
- 检查实体状态是否正常
- 查看 Home Assistant 日志

### 资源加载失败
- 确认 `www/deerma-water-card.js` 文件存在
- 检查 HTTP 视图是否正常注册
- 重启 Home Assistant
