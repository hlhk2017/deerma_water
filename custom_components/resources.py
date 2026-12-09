"""Lovelace resources registration for Deerma Water Purifier."""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from homeassistant.components.lovelace.resources import ResourceStorageCollection
from homeassistant.core import HomeAssistant
from homeassistant.helpers import aiohttp_client
from homeassistant.loader import async_get_integration

_LOGGER = logging.getLogger(__name__)

RESOURCE_URL = "/local/deerma-water-card.js"
RESOURCE_TYPE = "module"


async def async_register_resources(hass: HomeAssistant) -> bool:
    """Register Lovelace resources for the integration."""
    try:
        # Get integration info
        integration = await async_get_integration(hass, "deerma_water")
        frontend_path = Path(integration.file_path) / "www" / "deerma-water-card.js"
        
        # Check if resource file exists
        if not frontend_path.exists():
            _LOGGER.warning("Resource file not found: %s", frontend_path)
            return False

        # Get Lovelace resources
        if "lovelace" not in hass.data:
            _LOGGER.warning("Lovelace not available")
            return False

        lovelace_data = hass.data["lovelace"]
        
        # Handle different Home Assistant versions
        try:
            from awesomeversion import AwesomeVersion
            from homeassistant.const import __version__ as HA_VERSION
            
            if AwesomeVersion(HA_VERSION) >= "2025.2.0":
                resources: ResourceStorageCollection | None = lovelace_data.resources
            else:
                resources = lovelace_data.get("resources")
        except (ImportError, AttributeError):
            # Fallback for older versions
            resources = lovelace_data.get("resources")

        if resources is None:
            _LOGGER.warning("Cannot access Lovelace resources")
            return False

        # Check if using YAML mode
        if not hasattr(resources, "store") or resources.store is None:
            _LOGGER.info("YAML mode detected, resources should be added manually")
            return False

        # Check if resource already exists
        # Use local URL for custom components
        resource_url = "/deerma-water-card.js"
        
        # Try to find existing resource
        try:
            if hasattr(resources, "async_items"):
                existing_resources = await resources.async_items()
            elif hasattr(resources, "items"):
                existing_resources = resources.items()
            else:
                existing_resources = []
        except Exception:
            existing_resources = []
            
        for resource in existing_resources:
            if isinstance(resource, dict) and resource.get("url") == resource_url:
                _LOGGER.debug("Resource already registered: %s", resource_url)
                return True

        # Register the resource
        try:
            await resources.async_create_item(
                {
                    "res_type": RESOURCE_TYPE,
                    "url": resource_url,
                }
            )
            _LOGGER.info("Successfully registered Lovelace resource: %s", resource_url)
            return True
        except Exception as err:
            _LOGGER.error("Failed to register resource: %s", err)
            return False

    except Exception as err:
        _LOGGER.error("Failed to register Lovelace resources: %s", err, exc_info=True)
        return False


async def async_unregister_resources(hass: HomeAssistant) -> bool:
    """Unregister Lovelace resources."""
    try:
        if "lovelace" not in hass.data:
            return False

        lovelace_data = hass.data["lovelace"]
        
        try:
            from awesomeversion import AwesomeVersion
            from homeassistant.const import __version__ as HA_VERSION
            
            if AwesomeVersion(HA_VERSION) >= "2025.2.0":
                resources: ResourceStorageCollection | None = lovelace_data.resources
            else:
                resources = lovelace_data.get("resources")
        except (ImportError, AttributeError):
            resources = lovelace_data.get("resources")

        if resources is None:
            return False

        if not hasattr(resources, "store") or resources.store is None:
            return False

        integration = await async_get_integration(hass, "deerma_water")
        resource_url = f"/hacsfiles/{integration.domain}/deerma-water-card.js"
        
        # Find and remove the resource
        existing_resources = await resources.async_items() if hasattr(resources, "async_items") else []
        for resource in existing_resources:
            if resource.get("url") == resource_url:
                await resources.async_delete_item(resource["id"])
                _LOGGER.info("Successfully unregistered Lovelace resource: %s", resource_url)
                return True

        return False

    except Exception as err:
        _LOGGER.error("Failed to unregister Lovelace resources: %s", err, exc_info=True)
        return False
