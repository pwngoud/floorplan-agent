# Floor Plan Agent
FastAPI prototype for ground-floor planning with a scale SVG and an orbitable Three.js cutaway driven by the same geometry.

## Run locally
Requires Python 3.10+ and Node.js 20+.
```sh
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS / Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```
Open http://127.0.0.1:8000. Try generating the default fictional scenario, switch layouts, then choose **Larger kitchen** and regenerate. The API can be explored at http://127.0.0.1:8000/docs.

```sh
python -m unittest discover -s test -v
```

## What this proves
A structured brief produces two deterministic candidate layouts. Both views come from the API's room rectangles, including door edges. Code validates boundaries, rectangle overlap, passage adjacency and parking frontage. These are concept checks, not building-code validation. The initial planner supports rectangular plots, one storey, 1–3 bedrooms, 1–2 bathrooms, and optional parking, puja and wash space. The API uses metres; the form also accepts feet. The default brief is fictional.

## Next milestone
Use LangGraph to collect missing requirements, choose supported layout tools, explain trade-offs, and revise the same canonical plan. No LLM or LangGraph is wired in yet. Preserve the deterministic checks as tool results; an architect must verify a plan before construction.
