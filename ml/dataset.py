"""Reproducible synthetic navigation session generator for controlled ML evaluation.

Synthetic sessions are strictly tagged `is_synthetic=True` and kept completely separate
from real collected Umami database analytics.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import random
from typing import Any

DEFAULT_SEED = 42

NORMAL_SCENARIOS = (
    "homepage_browsing",
    "product_search",
    "product_comparison",
    "cart_interaction",
    "checkout_success",
    "ordinary_exit",
)

UNUSUAL_SCENARIOS = (
    "rapid_navigation",
    "repeated_page_visits",
    "repetitive_loop",
    "extremely_long_session",
    "high_event_frequency",
    "rare_sequence",
)


def _iso(base: datetime, offset_sec: float) -> str:
    return (base + timedelta(seconds=offset_sec)).isoformat().replace("+00:00", "Z")


def generate_normal_session(idx: int, rng: random.Random, base_time: datetime) -> dict[str, Any]:
    """Generates a single realistic normal visitor session."""
    scenario = NORMAL_SCENARIOS[idx % len(NORMAL_SCENARIOS)]
    events: list[dict[str, Any]] = []
    t = 0.0

    if scenario == "homepage_browsing":
        paths = ["/", "/features", "/pricing", "/about"]
    elif scenario == "product_search":
        paths = ["/", "/products", "/search", "/products/item-1"]
    elif scenario == "product_comparison":
        paths = ["/", "/products", "/compare", "/pricing"]
    elif scenario == "cart_interaction":
        paths = ["/", "/products/item-2", "/cart"]
    elif scenario == "checkout_success":
        paths = ["/", "/pricing", "/cart", "/checkout", "/thank-you"]
    else:  # ordinary_exit
        paths = ["/", "/blog"]

    for step_idx, path in enumerate(paths):
        events.append({"createdAt": _iso(base_time, t), "urlPath": path, "eventType": 1})
        if scenario == "cart_interaction" and step_idx == 1:
            t += rng.uniform(4.0, 12.0)
            events.append(
                {
                    "createdAt": _iso(base_time, t),
                    "urlPath": path,
                    "eventType": 2,
                    "eventName": "add-to-cart",
                }
            )
        elif scenario == "checkout_success" and step_idx == 3:
            t += rng.uniform(8.0, 20.0)
            events.append(
                {
                    "createdAt": _iso(base_time, t),
                    "urlPath": path,
                    "eventType": 2,
                    "eventName": "purchase-complete",
                }
            )
        t += rng.uniform(6.0, 32.0)

    return {
        "sessionId": f"syn-normal-{idx}",
        "is_synthetic": True,
        "scenario": scenario,
        "label": 0,  # 0 = normal
        "events": events,
    }


def generate_unusual_session(idx: int, rng: random.Random, base_time: datetime) -> dict[str, Any]:
    """Generates a single unusual visitor session across 6 distinct outlier archetypes."""
    scenario = UNUSUAL_SCENARIOS[idx % len(UNUSUAL_SCENARIOS)]
    events: list[dict[str, Any]] = []
    t = 0.0

    if scenario == "rapid_navigation":
        # 14 rapid page hits ~0.4-0.9s apart
        paths = ["/", "/products", "/pricing", "/docs", "/blog", "/about", "/contact"] * 2
        for path in paths:
            events.append({"createdAt": _iso(base_time, t), "urlPath": path, "eventType": 1})
            t += rng.uniform(0.4, 0.9)
    elif scenario == "repeated_page_visits":
        # Reloading /pricing 10 times consecutively
        for _ in range(10):
            events.append({"createdAt": _iso(base_time, t), "urlPath": "/pricing", "eventType": 1})
            t += rng.uniform(1.0, 3.0)
    elif scenario == "repetitive_loop":
        # Back-and-forth loop /docs -> /checkout -> /docs -> /checkout ...
        for _ in range(6):
            events.append({"createdAt": _iso(base_time, t), "urlPath": "/docs", "eventType": 1})
            t += rng.uniform(2.0, 5.0)
            events.append({"createdAt": _iso(base_time, t), "urlPath": "/checkout", "eventType": 1})
            t += rng.uniform(2.0, 5.0)
    elif scenario == "extremely_long_session":
        # 45+ minutes total duration with huge idle gaps
        for path in ["/", "/docs", "/api-reference", "/pricing", "/enterprise"]:
            events.append({"createdAt": _iso(base_time, t), "urlPath": path, "eventType": 1})
            t += rng.uniform(550.0, 950.0)
    elif scenario == "high_event_frequency":
        # Burst of 18 custom events on a single page
        events.append({"createdAt": _iso(base_time, t), "urlPath": "/products", "eventType": 1})
        for _ in range(18):
            t += rng.uniform(0.3, 0.8)
            events.append(
                {
                    "createdAt": _iso(base_time, t),
                    "urlPath": "/products",
                    "eventType": 2,
                    "eventName": "filter-toggle",
                }
            )
    else:  # rare_sequence
        # Unusual admin/error probe path sequence
        for path in ["/wp-admin", "/.env", "/404", "/500", "/debug/vars", "/404"]:
            events.append({"createdAt": _iso(base_time, t), "urlPath": path, "eventType": 1})
            t += rng.uniform(1.0, 4.0)

    return {
        "sessionId": f"syn-unusual-{idx}",
        "is_synthetic": True,
        "scenario": scenario,
        "label": 1,  # 1 = unusual
        "events": events,
    }


def generate_synthetic_dataset(
    n_normal: int = 120,
    n_unusual: int = 20,
    seed: int = DEFAULT_SEED,
) -> list[dict[str, Any]]:
    """Generates a deterministic, shuffled synthetic dataset with ground-truth labels."""
    rng = random.Random(seed)
    base_time = datetime(2026, 9, 30, 10, 0, 0, tzinfo=timezone.utc)

    sessions: list[dict[str, Any]] = []
    for i in range(n_normal):
        sessions.append(generate_normal_session(i, rng, base_time + timedelta(minutes=i * 3)))
    for j in range(n_unusual):
        sessions.append(
            generate_unusual_session(j, rng, base_time + timedelta(hours=12, minutes=j * 5))
        )

    rng.shuffle(sessions)
    return sessions


def split_train_test_sessions(
    seed: int = DEFAULT_SEED,
    train_normal: int = 100,
    train_unusual: int = 10,
    test_normal: int = 60,
    test_unusual: int = 20,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Generates disjoint training and evaluation splits using separate seeds to prevent leakage."""
    train_sessions = generate_synthetic_dataset(
        n_normal=train_normal, n_unusual=train_unusual, seed=seed
    )
    test_sessions = generate_synthetic_dataset(
        n_normal=test_normal, n_unusual=test_unusual, seed=seed + 1000
    )
    return train_sessions, test_sessions
