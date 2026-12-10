"""Lovelace resources registration for Deerma Water Purifier."""
from __future__ import annotations

import logging
import inspect
import time
from pathlib import Path
from typing import Any

from homeassistant.components.lovelace.resources import ResourceStorageCollection
from homeassistant.core import HomeAssistant
from homeassistant.helpers import aiohttp_client
from homeassistant.loader import async_get_integration

_LOGGER = logging.getLogger(__name__)

RESOURCE_URL = "/deerma-water-card.js"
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
        # Use the integration-served URL with an mtime cache-buster so a card
        # update is picked up without waiting out the 1h Cache-Control.
        base_url = "/deerma-water-card.js"
        try:
            version = int(frontend_path.stat().st_mtime)
        except OSError:
            version = int(time.time())
        resource_url = f"{base_url}?v={version}"
        
        # Try to find existing resource
        try:
            if hasattr(resources, "async_load") and not getattr(resources, "loaded", True):
                await resources.async_load()
            items_attr = getattr(resources, "async_items", None)
            if items_attr is not None:
                existing_resources = items_attr() if callable(items_attr) else items_attr
                if inspect.isawaitable(existing_resources):
                    existing_resources = await existing_resources
            elif hasattr(resources, "items"):
                existing_resources = resources.items()
            else:
                existing_resources = []
        except Exception:
            existing_resources = []
            
        matches = [
            r for r in existing_resources
            if isinstance(r, dict) and str(r.get("url", "")).split("?")[0] == base_url
        ]
        if matches:
            keep = matches[0]
            if isinstance(resources, ResourceStorageCollection) and keep.get("id"):
                if keep.get("url") != resource_url:
                    await resources.async_update_item(
                        keep["id"], {"res_type": RESOURCE_TYPE, "url": resource_url}
                    )
                    _LOGGER.info("Updated Lovelace resource: %s", resource_url)
                # 清理历史重复注册，避免同一模块被加载多次
                for extra in matches[1:]:
                    if extra.get("id"):
                        await resources.async_delete_item(extra["id"])
                        _LOGGER.info("Removed duplicate Lovelace resource: %s", extra.get("url"))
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
