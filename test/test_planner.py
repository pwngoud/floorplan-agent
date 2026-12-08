import itertools
import unittest

from fastapi.testclient import TestClient

from app import Brief, app, make_plan, validate


class PlannerTest(unittest.TestCase):
    def test_template_boundaries_and_feature_combinations(self):
        for w, d, park, puja, wash, b, baths in itertools.product(
            (8, 12.19, 20), (8, 8.42, 22), (True, False), (True, False), (True, False), (1, 3), (1, 2),
        ):
            brief = Brief(width=w, depth=d, parking=park, puja=puja, wash=wash,
                          bedrooms=b, bathrooms=baths)
            for option in [make_plan(brief), make_plan(brief, False)]:
                self.assertTrue(all(c["pass"] for c in option["checks"]), option)
                self.assertEqual(sum(s["name"].startswith("Bedroom") for s in option["spaces"]), b)

    def test_larger_kitchen_preserves_parking(self):
        normal = make_plan(Brief())
        revised = make_plan(Brief(revision="larger_kitchen"))
        find = lambda p, name: next(s for s in p["spaces"] if s["name"] == name)
        self.assertGreater(find(revised, "Kitchen")["h"], find(normal, "Kitchen")["h"])
        self.assertEqual(find(revised, "Parking"), find(normal, "Parking"))

    def test_validator_detects_overlapping_and_off_plot_rooms(self):
        result = make_plan(Brief())
        spaces = result["spaces"]
        spaces.append({**spaces[0], "x": -0.1, "w": 12})
        checks = validate(10, 11, spaces, "top")
        self.assertFalse(checks[0]["pass"])
        self.assertFalse(checks[1]["pass"])

    def test_api_and_static_page(self):
        client = TestClient(app)
        response = client.post("/api/plans", json={"road": "South", "parking": False})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["plans"]), 2)
        self.assertEqual(response.json()["plans"][0]["road"], "South")
        self.assertEqual(client.post("/api/plans", json={"width": 0}).status_code, 422)
        self.assertIn("Plot to plan", client.get("/").text)


if __name__ == "__main__":
    unittest.main()
