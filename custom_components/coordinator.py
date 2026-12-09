"""Data update coordinator for Deerma Water Purifier / Water Dispenser."""
from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import (
    DataUpdateCoordinator,
    UpdateFailed,
)

from .api_client import DeermaAPIClient
from .mqtt_client import DeermaMQTTClient
from .const import (
    DEFAULT_PRODUCT_TYPE,
    DOMAIN,
    MANUFACTURER,
    PRODUCT_TYPE_BY_CATEGORY,
)

_LOGGER = logging.getLogger(__name__)

SCAN_INTERVAL = timedelta(seconds=30)


class DeermaWaterCoordinator(DataUpdateCoordinator):
    """Coordinator for one Deerma/Philips water device."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        """Initialize the coordinator."""
        super().__init__(
            hass,
            _LOGGER,
            name=DOMAIN,
            update_interval=SCAN_INTERVAL,
        )
        self.entry = entry
        login_type = entry.data.get("login_type", "password")
        if login_type == "captcha":
            self.api_client = DeermaAPIClient(
                entry.data["phone"],
                login_type="captcha",
            )
        else:
            self.api_client = DeermaAPIClient(
                entry.data["phone"],
                password=entry.data.get("password"),
                login_type="password",
            )
        if "access_token" in entry.data:
            self.api_client.token = entry.data["access_token"]
        if "user_id" in entry.data:
            self.api_client.user_id = entry.data["user_id"]

        self.mqtt_client: DeermaMQTTClient | None = None
        self.device_entry: dict[str, Any] = self._resolve_device_entry(entry)
        device = self.device_entry.get("device", {})
        product = self.device_entry.get("product", {})

        self.device_id: str | None = (
            entry.data.get("device_id")
            or device.get("id")
            or self.device_entry.get("device_id")
            or self.device_entry.get("id")
        )
        self.category: str = product.get("category") or DEFAULT_PRODUCT_TYPE
        self.product_type: str = PRODUCT_TYPE_BY_CATEGORY.get(
            self.category, DEFAULT_PRODUCT_TYPE
        )
        self.model: str = (
            product.get("modelName")
            or self.device_entry.get("deviceNickname")
            or "Water Purifier"
        )
        self.series_name: str = product.get("seriesName") or ""
        self.category_name: str = product.get("categoryName") or ""
        self.device_name: str | None = (
            self.series_name
            or self.device_entry.get("deviceNickname")
            or self.model
        )

    @staticmethod
    def _resolve_device_entry(entry: ConfigEntry) -> dict[str, Any]:
        """Return the device payload this config entry is bound to.

        Older entries only stored the first device in the list; the cloud may
        reorder that list (a newly bound dispenser lands first), so resolve by
        the stored ``device_id`` and fall back to the first device.
        """
        devices = entry.data.get("devices", []) or []
        wanted = entry.data.get("device_id")
        if wanted:
            for item in devices:
                item_id = (
                    item.get("device", {}).get("id")
                    or item.get("device_id")
                    or item.get("id")
                )
                if item_id == wanted:
                    return item
        return devices[0] if devices else {}

    @property
    def device_info(self) -> dict[str, Any]:
        """DeviceInfo payload shared by every entity of this entry."""
        return {
            "identifiers": {(DOMAIN, self.device_id or "unknown")},
            "name": self.device_name or "飞利浦水健康",
            "manufacturer": MANUFACTURER,
            "model": f"{self.series_name} ({self.model})" if self.series_name else self.model,
            "suggested_area": self.category_name or None,
        }

    def get_show_attribute(self, attr_id: str) -> dict[str, Any]:
        """Return one ``showAttributes`` entry (SetTemp / SetOutlet) if known."""
        for attr in self.device_entry.get("showAttributes", []) or []:
            if attr.get("id") == attr_id:
                return attr
        return {}

    async def _async_update_data(self) -> dict:
        """Fetch data from API."""
        try:
            if not self.device_id:
                return self.data or {}  # Return existing data if no device_id

            # Preserve existing MQTT data if available
            existing_data = self.data or {}
            mqtt_data = {
                k: v for k, v in existing_data.items() if k not in ["water_data", "device_id"]
            }

            water_data = await self.api_client.get_water_data(
                self.device_id, self.product_type
            )

            # MQTT shadow data (most recent) takes priority over REST totals
            return {
                "water_data": water_data,
                "device_id": self.device_id,
                "category": self.category,
                "product_type": self.product_type,
                **mqtt_data,
            }
        except Exception as err:
            # On error, return existing data to preserve state
            if self.data:
                _LOGGER.warning("Error updating data, preserving existing data: %s", err)
                return self.data
            raise UpdateFailed(f"Error communicating with API: {err}") from err

    async def async_config_entry_first_refresh(self) -> None:
        """Refresh data for the first time."""
        if not self.api_client.token:
            _LOGGER.debug("No token found, logging in...")
            await self.api_client.login()
        await super().async_config_entry_first_refresh()

        if self.device_id:
            await self._setup_mqtt()

    async def _setup_mqtt(self) -> None:
        """Setup MQTT client for real-time updates."""
        if not self.device_id:
            _LOGGER.warning("Cannot setup MQTT: device_id is not available")
            return

        try:
            _LOGGER.info("Setting up MQTT client for device: %s", self.device_id)
            mqtt_config = {
                "access_token": self.entry.data.get("access_token"),
                "device_id": self.device_id,
            }
            self.mqtt_client = DeermaMQTTClient(
                hass=self.hass,
                device_id=self.device_id or "",
                callback=self._mqtt_callback,
                mqtt_config=mqtt_config,
                config_entry=self.entry,
            )
            success = await self.mqtt_client.async_connect()
            if success:
                _LOGGER.info("MQTT client connected successfully")
            else:
                _LOGGER.error("MQTT client connection failed")
                self.mqtt_client = None
        except Exception as err:
            _LOGGER.error("Failed to setup MQTT: %s", err, exc_info=True)
            self.mqtt_client = None

    def _mqtt_callback(self, payload: dict) -> None:
        """Handle MQTT message callback."""
        current_data = self.data or {}
        merged_data = {
            **current_data,
            **payload,
        }
        self.async_set_updated_data(merged_data)

    async def async_set_temperature(self, temp_code: str) -> bool:
        """Set temperature setting via MQTT."""
        if not self.device_id or not self.mqtt_client:
            _LOGGER.warning("MQTT client not available, cannot set temperature")
            return False
        return await self.mqtt_client.async_set_temperature(temp_code)

    async def async_set_flag(self, key: str, value: int) -> bool:
        """Set a boolean device setting (child lock, buzzer, ice modes)."""
        if not self.device_id or not self.mqtt_client:
            _LOGGER.warning("MQTT client not available, cannot set %s", key)
            return False
        return await self.mqtt_client.async_set_flag(key, value)

    async def async_set_water_volume(self, volume_code: str) -> bool:
        """Set water volume setting via MQTT."""
        if not self.device_id or not self.mqtt_client:
            _LOGGER.warning("MQTT client not available, cannot set water volume")
            return False
        return await self.mqtt_client.async_set_volume(volume_code)

    async def async_shutdown(self) -> None:
        """Shutdown the coordinator."""
        if self.mqtt_client:
            await self.mqtt_client.disconnect()
        await self.api_client.close()
