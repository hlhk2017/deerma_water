"""Switch entities for Deerma Water Purifier / Water Dispenser."""
from __future__ import annotations

import logging
from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import DeermaWaterCoordinator

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Deerma Water switch entities."""
    coordinator: DeermaWaterCoordinator = hass.data[DOMAIN][entry.entry_id]

    entities = [
        DeermaFlagSwitch(
            coordinator,
            entry,
            key="IceRefrigeratMode",
            name="冰块功能",
            icon="mdi:cube-outline",
            cloud_off=False,
        ),
        DeermaFlagSwitch(
            coordinator,
            entry,
            key="RefrigerationMode",
            name="冰水功能",
            icon="mdi:snowflake",
            cloud_off=False,
        ),
        DeermaFlagSwitch(
            coordinator,
            entry,
            key="LockKeySet",
            name="童锁键",
            icon="mdi:lock-outline",
            cloud_off=True,
        ),
        DeermaFlagSwitch(
            coordinator,
            entry,
            key="TouchBuzzerSet",
            name="蜂鸣声",
            icon="mdi:volume-high",
            cloud_off=True,
        ),
    ]

    async_add_entities(entities)


class DeermaFlagSwitch(CoordinatorEntity, SwitchEntity):
    """Switch backed by one integer shadow flag."""

    def __init__(
        self,
        coordinator: DeermaWaterCoordinator,
        entry: ConfigEntry,
        key: str,
        name: str,
        icon: str,
        cloud_off: bool,
    ) -> None:
        """Initialize the switch."""
        super().__init__(coordinator)
        self.coordinator = coordinator
        self._entry = entry
        self._key = key
        self._cloud_off = cloud_off
        self._attr_name = name
        self._attr_icon = icon
        self._attr_unique_id = f"{coordinator.device_id}_{key.lower()}"
        self._attr_device_info = DeviceInfo(**coordinator.device_info)

    @property
    def is_on(self) -> bool:
        """Return True when the shadow flag is 1."""
        value = (self.coordinator.data or {}).get(self._key)
        try:
            return int(value) == 1
        except (TypeError, ValueError):
            return False

    async def _set(self, value: int) -> None:
        ok = await self.coordinator.async_set_flag(self._key, value)
        if not ok:
            raise HomeAssistantError(f"下发 {self._attr_name} 失败，请检查 MQTT 连接")

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Turn the flag on."""
        await self._set(1)

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Turn the flag off.

        The vendor app only exposes turning these refrigeration modes on; the
        device ignores a cloud "off" for them, so mirror the app instead of
        pretending the switch worked.
        """
        if not self._cloud_off:
            raise HomeAssistantError(
                f"{self._attr_name}只能开启，关闭需要在机器面板上操作（App 同样不支持关闭）"
            )
        await self._set(0)
