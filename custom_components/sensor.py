"""Sensor entities for Deerma Water Purifier / Water Dispenser."""
from __future__ import annotations

import logging
from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from homeassistant.const import UnitOfVolume

from .const import (
    DOMAIN,
    ATTR_TOTAL_WATER,
    ATTR_TAP_WATER_TDS,
    ATTR_PURIFIED_TDS,
    ATTR_AQP_FILTER_LIFE,
    ATTR_PC5IN1_FILTER_LIFE,
    ATTR_AVG_TDS,
    ATTR_STATUS,
    ATTR_ERROR_CODE,
)
from .coordinator import DeermaWaterCoordinator

_LOGGER = logging.getLogger(__name__)

STATUS_MAP = {
    0: "停机",
    1: "待机",
    2: "制水",
    3: "出水",
    4: "加热",
    5: "制冷",
    6: "缺水",
    7: "故障",
}


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Deerma Water sensor entities."""
    coordinator: DeermaWaterCoordinator = hass.data[DOMAIN][entry.entry_id]

    entities = [
        DeermaTotalWaterSensor(coordinator, entry),
        DeermaPurifiedTDSSensor(coordinator, entry),
        DeermaStatusSensor(coordinator, entry),
        DeermaErrorCodeSensor(coordinator, entry),
    ]

    if coordinator.product_type == "WaterPurifier":
        entities += [
            DeermaTapWaterTDSSensor(coordinator, entry),
            DeermaAQPFilterLifeSensor(coordinator, entry),
        ]

    entities.append(DeermaPC5IN1FilterLifeSensor(coordinator, entry))

    async_add_entities(entities)


class DeermaBaseSensor(CoordinatorEntity, SensorEntity):
    """Base class for Deerma sensor entities."""

    def __init__(
        self,
        coordinator: DeermaWaterCoordinator,
        entry: ConfigEntry,
    ) -> None:
        """Initialize the sensor entity."""
        super().__init__(coordinator)
        self.coordinator = coordinator
        self._entry = entry
        self._last_value = None
        self._attr_device_info = DeviceInfo(**coordinator.device_info)

    def _data(self) -> dict[str, Any]:
        return self.coordinator.data or {}


class DeermaTotalWaterSensor(DeermaBaseSensor):
    """Sensor for total water consumption."""

    _attr_unique_id = "deerma_total_water"
    _attr_name = "总用水量"
    _attr_native_unit_of_measurement = UnitOfVolume.LITERS
    _attr_icon = "mdi:water"
    _attr_state_class = SensorStateClass.TOTAL_INCREASING

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_total_water"

    @property
    def native_value(self) -> float | None:
        water_data = self._data().get("water_data", {})
        total_data = water_data.get("total", {}) or {}
        total_water = total_data.get("totalWater")
        if total_water is not None:
            try:
                value = float(total_water)
                self._last_value = value
                return value
            except (ValueError, TypeError):
                pass
        return self._last_value

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        water_data = self._data().get("water_data", {})
        total_data = water_data.get("total", {}) or {}
        return {
            ATTR_TOTAL_WATER: total_data.get("totalWater", 0.0),
            ATTR_AVG_TDS: total_data.get("averageTds", 0.0),
            "daily_data": water_data.get("daily", []),
            "weekly_data": water_data.get("weekly", []),
            "monthly_data": water_data.get("monthly", []),
        }


class DeermaTapWaterTDSSensor(DeermaBaseSensor):
    """Sensor for tap water TDS value."""

    _attr_unique_id = "deerma_tap_water_tds"
    _attr_name = "自来水TDS"
    _attr_native_unit_of_measurement = "ppm"
    _attr_icon = "mdi:water-check"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_tap_water_tds"

    @property
    def native_value(self) -> float | None:
        data = self._data()
        tds = (
            data.get("TapWaterTDS")
            or data.get("TapWaterTds")
            or data.get("tapWaterTds")
            or data.get("tap_water_tds")
            or data.get("input_tds")
            or data.get("inputTds")
        )
        # Fall back to the daily average reported by the water API
        if tds is None:
            total = (data.get("water_data", {}) or {}).get("total", {}) or {}
            tds = total.get("avgTapWaterTds") or total.get("avgTapWaterTds")
        if tds is not None:
            try:
                value = float(tds)
                self._last_value = value
                return value
            except (ValueError, TypeError):
                pass
        return self._last_value


class DeermaPurifiedTDSSensor(DeermaBaseSensor):
    """Sensor for purified water TDS value."""

    _attr_unique_id = "deerma_purified_tds"
    _attr_name = "净水TDS"
    _attr_native_unit_of_measurement = "ppm"
    _attr_icon = "mdi:water-check-outline"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_purified_tds"

    @property
    def native_value(self) -> float | None:
        data = self._data()
        tds = (
            data.get("TDS")
            or data.get("Tds")
            or data.get("tds")
            or data.get("purified_tds")
            or data.get("purifiedTds")
            or data.get("output_tds")
            or data.get("outputTds")
        )
        if tds is not None:
            try:
                value = float(tds)
                self._last_value = value
                return value
            except (ValueError, TypeError):
                pass
        return self._last_value


class DeermaAQPFilterLifeSensor(DeermaBaseSensor):
    """Sensor for AQP filter life."""

    _attr_unique_id = "deerma_aqp_filter_life"
    _attr_name = "AQP滤芯寿命"
    _attr_native_unit_of_measurement = "%"
    _attr_icon = "mdi:filter"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_aqp_filter_life"

    @property
    def native_value(self) -> float | None:
        data = self._data()
        life = (
            data.get("AQPLife")
            or data.get("AqpFilterLife")
            or data.get("aqpFilterLife")
            or data.get("aqp_filter_life")
            or data.get("filter1_life")
            or data.get("filter1Life")
            or data.get("AQPFilterLife")
            or data.get("AQPFilterLifeTime")
        )
        if life is not None:
            try:
                value = float(life)
                self._last_value = value
                return value
            except (ValueError, TypeError):
                pass
        return self._last_value


class DeermaPC5IN1FilterLifeSensor(DeermaBaseSensor):
    """Sensor for PC5IN1 filter life."""

    _attr_unique_id = "deerma_pc5in1_filter_life"
    _attr_name = "PC5IN1滤芯寿命"
    _attr_native_unit_of_measurement = "%"
    _attr_icon = "mdi:filter-variant"
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_pc5in1_filter_life"

    @property
    def native_value(self) -> float | None:
        data = self._data()
        # Note the exact cloud casing: PC5in1FilterLife (lower-case "in").
        life = (
            data.get("PC5in1FilterLife")
            or data.get("PC5in1Life")
            or data.get("PC5IN1Life")
            or data.get("Pc5in1FilterLife")
            or data.get("pc5in1FilterLife")
            or data.get("pc5in1_filter_life")
            or data.get("filter2_life")
            or data.get("filter2Life")
        )
        if life is not None:
            try:
                value = float(life)
                self._last_value = value
                return value
            except (ValueError, TypeError):
                pass
        return self._last_value


class DeermaStatusSensor(DeermaBaseSensor):
    """Sensor for the running state reported by the device shadow."""

    _attr_unique_id = "deerma_status"
    _attr_name = "设备状态"
    _attr_icon = "mdi:state-machine"

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_status"

    @property
    def native_value(self) -> str | None:
        status = self._data().get("Status")
        if status is None:
            return "离线"
        try:
            return STATUS_MAP.get(int(status), f"状态{int(status)}")
        except (ValueError, TypeError):
            return str(status)


class DeermaErrorCodeSensor(DeermaBaseSensor):
    """Sensor for the device error code."""

    _attr_unique_id = "deerma_error_code"
    _attr_name = "故障码"
    _attr_icon = "mdi:alert-circle-outline"

    def __init__(self, coordinator, entry) -> None:
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_error_code"

    @property
    def native_value(self) -> str | None:
        code = self._data().get("ErrorCode")
        if code is None:
            return None
        code = str(code).strip()
        return "正常" if code in ("00", "0", "") else code
