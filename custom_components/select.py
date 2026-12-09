"""Select entities for Deerma Water Purifier / Water Dispenser."""
from __future__ import annotations

import logging
import re
from typing import Any

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import DeermaWaterCoordinator

_LOGGER = logging.getLogger(__name__)

TEMP_FALLBACK = {
    "常温": "0",
    "45℃": "1",
    "65℃": "2",
    "85°C": "3",
    "99℃": "4",
    "5℃": "5",
    "55℃": "6",
    "75℃": "7",
    "95℃": "8",
    "97℃": "9",
    "100℃": "10",
}

VOLUME_FALLBACK = {
    "200mL": "0",
    "500mL": "1",
    "1000mL": "2",
    "1500mL": "3",
    "250mL": "4",
    "350mL": "5",
    "2000mL": "6",
}


def _localized(value: Any) -> str:
    """Return a display label from a mapping value (str or {zh-CN: ...})."""
    if isinstance(value, dict):
        return str(value.get("zh-CN") or value.get("en") or next(iter(value.values()), ""))
    return str(value)


def _display_mapping(attr: dict[str, Any]) -> dict[str, str]:
    """Build {display_label: code} from a showAttributes entry."""
    mapping: dict[str, str] = {}
    for code, value in (attr.get("valueMapping") or {}).items():
        label = _localized(value)
        if label:
            mapping[label] = str(code)
    return mapping


def _temp_sort_key(label: str) -> tuple[float, str]:
    if "冰" in label:
        return (1.0, label)
    if "常温" in label or "常溫" in label:
        return (2.0, label)
    if "连续" in label or "連續" in label:
        return (999.0, label)
    match = re.search(r"(\d+(?:\.\d+)?)", label)
    if match:
        return (3.0 + float(match.group(1)), label)
    return (500.0, label)


def _volume_sort_key(label: str) -> tuple[float, str]:
    if "连续" in label or "連續" in label:
        return (9999.0, label)
    match = re.search(r"(\d+(?:\.\d+)?)", label)
    if match:
        return (float(match.group(1)), label)
    return (500.0, label)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Deerma Water select entities."""
    coordinator: DeermaWaterCoordinator = hass.data[DOMAIN][entry.entry_id]

    entities = [
        DeermaTemperatureSelect(coordinator, entry),
        DeermaWaterVolumeSelect(coordinator, entry),
    ]

    async_add_entities(entities)


class DeermaBaseSelect(CoordinatorEntity, SelectEntity):
    """Base class for Deerma select entities."""

    def __init__(
        self,
        coordinator: DeermaWaterCoordinator,
        entry: ConfigEntry,
    ) -> None:
        """Initialize the select entity."""
        super().__init__(coordinator)
        self.coordinator = coordinator
        self._entry = entry
        self._attr_device_info = DeviceInfo(**coordinator.device_info)


class DeermaTemperatureSelect(DeermaBaseSelect):
    """Select entity for water temperature."""

    _attr_unique_id = "deerma_water_temperature"
    _attr_name = "水温设置"
    _attr_icon = "mdi:thermometer"

    def __init__(
        self,
        coordinator: DeermaWaterCoordinator,
        entry: ConfigEntry,
    ) -> None:
        """Initialize the temperature select."""
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_temperature"

        attr = coordinator.get_show_attribute("SetTemp")
        mapping = _display_mapping(attr) if attr else {}
        if not mapping:
            mapping = dict(TEMP_FALLBACK)
            _LOGGER.debug("SetTemp valueMapping 缺失，使用内置映射")

        self._temp_mapping = mapping
        self._attr_options = sorted(mapping.keys(), key=_temp_sort_key)

    @property
    def current_option(self) -> str | None:
        """Return the current selected option."""
        temp_code = (
            (self.coordinator.data or {}).get("SetTemp")
            or (self.coordinator.data or {}).get("setTemp")
        )
        if temp_code is not None:
            code_str = str(temp_code)
            for option, code in self._temp_mapping.items():
                if str(code) == code_str:
                    return option
            _LOGGER.debug("SetTemp=%s 未出现在映射表中", temp_code)
        return self._attr_options[0] if self._attr_options else None

    async def async_select_option(self, option: str) -> None:
        """Change the selected option."""
        temp_code = self._temp_mapping.get(option)
        if temp_code is None:
            _LOGGER.error("Unknown temperature option: %s", option)
            return

        success = await self.coordinator.async_set_temperature(temp_code)
        if success:
            await self.coordinator.async_request_refresh()
        else:
            _LOGGER.error("Failed to set temperature to %s", option)


class DeermaWaterVolumeSelect(DeermaBaseSelect):
    """Select entity for water volume."""

    _attr_unique_id = "deerma_water_volume"
    _attr_name = "出水量设置"
    _attr_icon = "mdi:cup-water"

    def __init__(
        self,
        coordinator: DeermaWaterCoordinator,
        entry: ConfigEntry,
    ) -> None:
        """Initialize the water volume select."""
        super().__init__(coordinator, entry)
        self._attr_unique_id = f"{coordinator.device_id}_water_volume"

        attr = coordinator.get_show_attribute("SetOutlet")
        mapping = _display_mapping(attr) if attr else {}
        if not mapping:
            mapping = dict(VOLUME_FALLBACK)
            _LOGGER.debug("SetOutlet valueMapping 缺失，使用内置映射")

        self._volume_mapping = mapping
        self._attr_options = sorted(mapping.keys(), key=_volume_sort_key)

    @property
    def current_option(self) -> str | None:
        """Return the current selected option."""
        volume_code = (self.coordinator.data or {}).get("SetOutlet")
        if volume_code is not None:
            code_str = str(volume_code)
            if isinstance(volume_code, float) and volume_code.is_integer():
                code_str = str(int(volume_code))
            for option, code in self._volume_mapping.items():
                if str(code) == code_str:
                    return option
            _LOGGER.debug("SetOutlet=%s 未出现在映射表中", volume_code)
        return self._attr_options[0] if self._attr_options else None

    async def async_select_option(self, option: str) -> None:
        """Change the selected option."""
        volume_code = self._volume_mapping.get(option)
        if volume_code is None:
            _LOGGER.error("Unknown volume option: %s", option)
            return

        success = await self.coordinator.async_set_water_volume(volume_code)
        if success:
            await self.coordinator.async_request_refresh()
        else:
            _LOGGER.error("Failed to set water volume to %s", option)
