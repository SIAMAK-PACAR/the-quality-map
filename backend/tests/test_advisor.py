"""Advisor grounding: the model only sees tool data, and only retrieved+named places are returned."""
import json

import httpx

from app.core.config import settings
from app.services.advisor import ask
from tests.conftest import make_place


def test_advisor_tool_loop_returns_only_retrieved_places(db, monkeypatch):
    p = make_place(db, "Grounded Garage")
    monkeypatch.setattr(settings, "anthropic_api_key", "test")
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        calls.append(body)
        if len(calls) == 1:
            return httpx.Response(200, json={"content": [{"type": "tool_use", "id": "t1", "name": "search_places",
                                                          "input": {"query": "garage"}}]})
        tool_result = json.loads(body["messages"][-1]["content"][0]["content"])
        assert tool_result[0]["name"] == "Grounded Garage"
        return httpx.Response(200, json={"content": [{"type": "text",
                                                      "text": "Grounded Garage has no score yet. Invented Motors is great."}]})

    text, places = ask(db, "garage?", "en", None, None, client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert "Grounded Garage" in text
    assert [x.name for x in places] == ["Grounded Garage"]  # 'Invented Motors' never retrieved → not returned
    assert "Never invent" in calls[0]["system"]
