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

## 自动识别（默认）

卡片会从实体注册表里查找 `deerma_water` 平台的实体，并按唯一 ID 后缀自动关联：

| 用途 | 实体名称（优先）/ 唯一ID后缀（兜底） |
|---|---|
| 总用水量 | `_total_water` |
| 自来水 TDS | `_tap_water_tds` |
| 净水 TDS | `_purified_tds` |
| AQP 滤芯 | `_aqp_filter_life` |
| PC5IN1 滤芯 | `_pc5in1_filter_life` |
| 水温设置 | `_temperature`（select） |
| 出水量设置 | `_water_volume`（select） |
| 一键55℃ | `_quick_55`（button） |
| 冰块/冰水/童锁/蜂鸣 | `_icerefrigeratmode` / `_refrigerationmode` / `_lockkeyset` / `_touchbuzzerset`（switch） |

> 说明：Lovelace 前端只下发精简注册表（`ei/pl/di/en`），没有 `unique_id`，所以卡片实际按实体名称匹配，后缀只在能拿到完整注册表时生效。

账号下有多台设备时，在编辑器「设备」里选一台；留空则用第一台有总用水量传感器的设备。

## 显示项与快捷控制

编辑器里的「显示项」勾选控制以下区块：控制面板、用水统计、TDS、滤芯寿命、用水日历、费用。关闭的区块不渲染。

控制面板：

- 水温 / 出水量：读取 select 实体的 `options` 渲染为胶囊按钮，点击调用 `select.select_option`；
- 童锁 / 蜂鸣：点击调用 `switch.toggle`；
- 冰块 / 冰水：运行中显示状态，未运行时只提供「开启」（与官方 App 一致，关闭需在机器面板操作）；
- 一键55℃：调用 `button.press`。

## YAML 配置参考

```yaml
type: custom:deerma-water-card
title: 飞利浦水健康
price_per_liter: 0.1
# device: 76399b0c129da446595c5dabc2e99346   # 可选，留空自动识别
show:
  controls: true
  stats: true
  tds: true
  filters: true
  calendar: true
  cost: true
# entities:                                    # 可选，高级覆盖
#   total_water: sensor.xxx_total_water
```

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
