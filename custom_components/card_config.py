"""Card configuration helper for Deerma Water Purifier."""
from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)


async def generate_card_config(hass: HomeAssistant, entry_id: str) -> dict[str, Any]:
    """Generate card configuration for the integration entry."""
    try:
        # Get coordinator
        coordinator = hass.data[DOMAIN].get(entry_id)
        if not coordinator:
            _LOGGER.error("Coordinator not found for entry: %s", entry_id)
            return {}

        device_id = coordinator.device_id
        if not device_id:
            _LOGGER.error("Device ID not found")
            return {}

        # Get entity registry
        entity_registry = er.async_get(hass)
        
        # Find entities for this device
        entities = {}
        for entity_id, entity_entry in entity_registry.entities.items():
            if entity_entry.config_entry_id == entry_id:
                entity_unique_id = entity_entry.unique_id
                
                # Map entities by their unique_id pattern
                if "total_water" in entity_unique_id:
                    entities["total_water"] = entity_id
                elif "tap_water_tds" in entity_unique_id:
                    entities["tap_water_tds"] = entity_id
                elif "purified_tds" in entity_unique_id:
                    entities["purified_tds"] = entity_id
                elif "aqp_filter_life" in entity_unique_id:
                    entities["aqp_filter_life"] = entity_id
                elif "pc5in1_filter_life" in entity_unique_id:
                    entities["pc5in1_filter_life"] = entity_id

        # Generate card configuration
        card_config = {
            "type": "custom:deerma-water-card",
            "title": coordinator.device_name or "飞利浦水健康",
            "device_id": device_id,
            "entities": entities,
            "price_per_liter": 0.1,  # 默认每升0.1元，用户可以在UI中修改
        }

        return card_config

    except Exception as err:
        _LOGGER.error("Failed to generate card config: %s", err, exc_info=True)
        return {}


def get_card_yaml_example(entry_id: str) -> str:
    """Get example YAML configuration for the card."""
    return f"""
# 飞利浦水健康卡片配置示例
# 在 Lovelace 仪表盘中添加以下配置：

type: custom:deerma-water-card
title: 飞利浦水健康
device_id: YOUR_DEVICE_ID
price_per_liter: 0.1  # 每升水的价格（元），可根据实际情况调整
entities:
  total_water: sensor.{entry_id}_total_water
  tap_water_tds: sensor.{entry_id}_tap_water_tds
  purified_tds: sensor.{entry_id}_purified_tds
  aqp_filter_life: sensor.{entry_id}_aqp_filter_life
  pc5in1_filter_life: sensor.{entry_id}_pc5in1_filter_life
"""
