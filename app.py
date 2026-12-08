"""A deliberately bounded, single-floor concept planner."""
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).parent


class Brief(BaseModel):
    width: float = Field(10, ge=8, le=20)
    depth: float = Field(11, ge=8, le=22)
    road: Literal["West", "East", "North", "South"] = "West"
    bedrooms: int = Field(2, ge=1, le=3)
    bathrooms: int = Field(2, ge=1, le=2)
    parking: bool = True
    puja: bool = True
    wash: bool = True
    revision: Literal["balanced", "larger_kitchen", "larger_living"] = "balanced"


def area(name, x, y, w, h, kind="room", door=None):
    return dict(name=name, x=round(x, 4), y=round(y, 4), w=round(w, 4),
                h=round(h, 4), kind=kind, door=door)


def split(names, x, y, w, h, door, weights=None):
    weights = weights or [1] * len(names)
    edge = y
    out = []
    for name, weight in zip(names, weights, strict=True):
        size = h * weight / sum(weights)
        out.append(area(name, x, edge, w, size, door=door))
        edge += size
    return out


def validate(width, depth, spaces, front):
    tol = 0.00025
    in_bounds = all(
        s["x"] >= 0 and s["y"] >= 0 and s["w"] > 0 and s["h"] > 0
        and s["x"] + s["w"] <= width + tol and s["y"] + s["h"] <= depth + tol
        for s in spaces
    )
    no_overlaps = all(not (
        min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]) > tol
        and min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]) > tol
    ) for index, a in enumerate(spaces) for b in spaces[index + 1:])
    passage = next((s for s in spaces if s["kind"] == "passage"), None)
    connected = bool(passage) and all(
        (s["door"] == "east" and abs(s["x"] + s["w"] - passage["x"]) < tol
         or s["door"] == "west" and abs(s["x"] - passage["x"] - passage["w"]) < tol)
        and s["y"] >= passage["y"] - tol
        and s["y"] + s["h"] <= passage["y"] + passage["h"] + tol
        for s in spaces if s["kind"] == "room"
    )
    parking = next((s for s in spaces if s["kind"] == "parking"), None)
    road_access = not parking or ((front == "top" and parking["y"] == 0)
                                   or (front == "bottom" and parking["y"] + parking["h"] == depth)
                                   or (front == "left" and parking["x"] == 0)
                                   or (front == "right" and parking["x"] + parking["w"] == width))
    return [
        {"label": "All spaces inside plot", "pass": in_bounds},
        {"label": "No floor-area overlaps", "pass": no_overlaps},
        {"label": "Rooms share a passage edge", "pass": connected},
        {"label": "Parking touches road frontage", "pass": road_access},
    ]


def make_plan(brief: Brief, kitchen_first=True):
    # Use road-normal coordinates. On-screen north rotates with the compass.
    across, depth = brief.width, brief.depth
    apron = 5 if brief.parking else 0.8
    passage = 1.2
    left = (across - passage) * (0.54 if kitchen_first else 0.46)
    service_names = ["Living", "Kitchen"] + (["Puja room"] if brief.puja else [])
    service_weights = [1.5, 1.3, *([0.55] if brief.puja else [])]
    if brief.revision == "larger_kitchen":
        service_weights[1] = 2.1
    if brief.revision == "larger_living":
        service_weights[0] = 2.35
    private_names = [f"Bedroom {i}" for i in range(1, brief.bedrooms + 1)]
    private_names += [f"Bathroom {i}" for i in range(1, brief.bathrooms + 1)]
    if brief.wash:
        private_names += ["Wash area"]
    private_weights = [2] * brief.bedrooms + [1] * brief.bathrooms + ([0.8] if brief.wash else [])
    usable = depth - apron
    if not kitchen_first:
        service_names.reverse()
        service_weights.reverse()
    spaces = [
        area("Passage", left, apron, passage, usable, "passage"),
        *split(service_names, 0, apron, left, usable, "east", service_weights),
        *split(private_names, left + passage, apron, across - left - passage,
               usable, "west", private_weights),
    ]
    if brief.parking:
        spaces += [area("Parking", 0, 0, 2.8, apron, "parking")]
    spaces += [area("Entry court", 2.8 if brief.parking else 0, 0,
                    across - (2.8 if brief.parking else 0), apron, "outdoor")]
    checks = validate(across, depth, spaces, "top")
    cautions = [
        "Concept only: no setbacks, structure, accessibility or local approvals checked.",
        "The diagram assumes a rectangular plot with the road shown at the top.",
    ]
    if any(s["kind"] == "room" and s["h"] < 1.25 for s in spaces):
        cautions.append("Some rooms are shallow in this concept. Increase plot depth or request fewer rooms.")
    return {
        "name": "Open living first" if kitchen_first else "Private entry option",
        "width": across, "depth": depth, "road": brief.road, "spaces": spaces,
        "checks": checks, "cautions": cautions,
    }


app = FastAPI(title="Floor Plan Agent — concept planner", version="0.1.0")


@app.post("/api/plans")
def layouts(brief: Brief):
    return {"plans": [make_plan(brief), make_plan(brief, False)], "revision": brief.revision}


if (ROOT / "node_modules" / "three").exists():
    app.mount("/vendor/three", StaticFiles(directory=ROOT / "node_modules" / "three"), name="three")
app.mount("/", StaticFiles(directory=ROOT / "public", html=True), name="app")
