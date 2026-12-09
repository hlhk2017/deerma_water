"""HTTP views for Deerma Water Purifier."""
from __future__ import annotations

import logging
from pathlib import Path

from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant, callback
from homeassistant.loader import async_get_integration

_LOGGER = logging.getLogger(__name__)


@callback
def async_register_http_views(hass: HomeAssistant) -> None:
    """Register HTTP views for the integration."""
    integration = hass.data.get("deerma_water_integration")
    if not integration:
        return

    hass.http.register_view(DeermaWaterCardView(integration))


class DeermaWaterCardView(HomeAssistantView):
    """View to serve the Deerma Water Card JavaScript file."""

    url = "/deerma-water-card.js"
    name = "deerma:water-card"
    requires_auth = False

    def __init__(self, integration) -> None:
        """Initialize the view."""
        self.integration = integration

    async def get(self, request: web.Request) -> web.Response:
        """Serve the JavaScript file."""
        try:
            hass = request.app["hass"]
            file_path = Path(self.integration.file_path) / "www" / "deerma-water-card.js"
            
            if not file_path.exists():
                _LOGGER.error("Resource file not found: %s", file_path)
                return web.Response(status=404)

            # Use async file reading
            content = await hass.async_add_executor_job(
                lambda: file_path.read_text(encoding="utf-8")
            )

            return web.Response(
                text=content,
                content_type="application/javascript",
                headers={
                    "Cache-Control": "public, max-age=3600",
                },
            )
        except Exception as err:
            _LOGGER.error("Error serving resource file: %s", err)
            return web.Response(status=500)
