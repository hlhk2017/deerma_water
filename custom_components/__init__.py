"""Deerma Water Purifier integration."""
from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import DOMAIN
from .coordinator import DeermaWaterCoordinator
from .resources import async_register_resources, async_unregister_resources
from .http import async_register_http_views

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [Platform.SELECT, Platform.SENSOR, Platform.BUTTON, Platform.SWITCH]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Deerma Water Purifier from a config entry."""
    coordinator = DeermaWaterCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})
    hass.data[DOMAIN][entry.entry_id] = coordinator

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # Register HTTP views and Lovelace resources (only once)
    if f"{DOMAIN}_http_registered" not in hass.data:
        integration = await async_get_integration(hass, DOMAIN)
        hass.data["deerma_water_integration"] = integration
        async_register_http_views(hass)
        hass.data[f"{DOMAIN}_http_registered"] = True
        
        # Register Lovelace resources
        await async_register_resources(hass)
        hass.data[f"{DOMAIN}_resources_registered"] = True

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        coordinator = hass.data[DOMAIN].pop(entry.entry_id)
        await coordinator.async_shutdown()
        
        # Check if there are other entries, if not, unregister resources
        if not hass.data.get(DOMAIN):
            await async_unregister_resources(hass)
            hass.data.pop(f"{DOMAIN}_resources_registered", None)

    return unload_ok
