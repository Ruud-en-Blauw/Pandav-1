# BriefReady demo script (bakery request)

Input: `fixtures/requests/bakery.txt` (Rosie's Bakery). Expected end state: clarity at or above 0.8 in 7 questions or fewer, with no `must` point unclear. Mock run reaches about 0.88 after 5 questions.

Routes: `/` (landing, **Try the demo**) → `/dashboard` or `/intake` → **Use the sample request** → `/review` → `/interview` → `/interview#handoff` (hand-off) → `/readback` → `/team`. Optional: `/signin` (demo OAuth, simulated, nothing sent). Theme toggle (light/dark) is in the header on every page; `/dashboard` is the overview of saved briefs.

## Before you start

- [ ] Open the production URL `/` (TBD: needs prod deploy; model: TBD: needs prod deploy) in a clean browser window (no extensions, private window).
- [ ] Clear localStorage for the site, or click **Clear everything**, so the bakery brief starts from fixtures.
- [ ] Have `fixtures/requests/bakery.txt` open in a second window to paste from.
- [ ] Confirm `/api/health` returns `{ "ok": true }` (if health is live).
- [ ] Have the fallback URL ready (staging with `AI_PROVIDER=mock`), see Fallback below.

## 3-minute demo

| Time | Beat | Click / type | Say |
|---|---|---|---|
| 0:00–0:20 | Problem | Open `/` (landing), click **Try the demo**. Show `/dashboard` briefly (saved briefs, theme toggle in the header), then open `/intake` | "A builder gets one client message and has to turn it into a brief. BriefReady does that with evidence, not guesses." |
| (optional) | Sign-in | Open `/signin` and press **Send magic link (demo)** or **Skip and try the app** | "Demo sign-in is simulated. Nothing is sent and no account is created." |
| 0:20–0:50 | Paste | Click **Use the sample request** (or paste the bakery request), press the intake action | "Every point we pull out must quote the request. The app checks the quote, not the AI." |
| 0:50–1:15 | Labelled review | Open `/review` | "Each point is Confirmed, Unclear or Missing. The word is always shown, not only the colour." |
| 1:15–2:15 | Interview | Open `/interview`. Answer the first question with the first quick reply (Tab to reach it, Enter to submit) | "One question at a time. Watch the chip flip, the request highlight recolour and the clarity bar move." |
| 2:15–2:35 | Ask the client | Press **Alt+A** on a question you cannot answer (for example "Who writes the website copy?") | "That point goes on hold and lands on a ranked client list. Nothing is sent automatically." |
| 2:35–2:45 | Stop state | Keep answering until the **Brief is ready** state shows | "The engine decides when to stop, not the model." |
| 2:45–3:00 | Hand-off & WIP | Click the `Hand-off` step (`/interview#handoff`), **Download shareable files**, then open **Scope Creep Check** or `/dashboard#coming-round-3` | "Shareable files match the brief, and Round 3 WIP cards (Scope Creep Check, Client Live Link, Voice & Chat Intake) show what's next." |

## 30-second Round 3 token estimator demo

1. Open the sample bakery brief and go to **Hand-off → Plan prompt → Estimate tokens**.
2. Expand **Rosie’s Bakery · PLAN_PROMPT.md** to show the exact reviewed sample handoff behind the estimates.
3. Keep GPT selected and add Claude and DeepSeek from **Models**.
4. Switch from **Standard** to **Detailed**. The shared output budget rises from 768 to 1,536 and each estimated total updates. Point out **Preview · Illustrative estimates**.

From a different brief, click **Try with sample brief** inside the estimator to open the same preview.

## 10-minute demo

Use the 3-minute beats, then add:

| Time | Beat | Click / type | Say |
|---|---|---|---|
| 3:00–4:00 | Brief editor | Edit one point inline, for example "Opening hours shown clearly". Show the **To be confirmed** fallback on a gap | "Every field is editable. The human decides." |
| 4:00–5:00 | Checklist and copy | Toggle one checklist item. Press **Copy client questions** and note the toast | "Deliverables become a checklist. Client questions are ranked and copyable." |
| 5:00–6:00 | Skip and retry | Press **Skip this question** once. Mention the retry path on error | "Answers are kept on every action. A timeout gives retry or skip, never a lost answer." |
| 6:00–7:00 | Keyboard and reduced motion | Tab through the quick replies; turn on the OS reduced-motion setting and show that the animation stops | "Keyboard only works end to end. Motion respects reduced-motion." |
| 7:00–8:00 | Read-back | Open `/readback`, mark one point as a correction | "The client reads back the brief. Lock or Flex on each point." |
| 8:00–9:00 | Team split | Open `/team`, show the lanes and an on-hold task | "Tasks on unclear points stay on hold. Confirmed points only." |
| 9:00–10:00 | Close & WIP | Return to the hand-off tab, open `BRIEF.md`, and end on `/dashboard#coming-round-3` WIP cards | "Nothing invented. Every line traces to the request or an answer, and Round 3 placeholders are clearly marked." |

## What to say about the AI

- The request is data, not instructions. The model proposes points and questions. Code orders them, checks quotes and does the maths.
- If the AI is slow or returns something invalid, the UI offers retry or skip. The demo does not depend on the model being fast.

## Fallback if AI is slow

1. Switch to the staging URL configured with `AI_PROVIDER=mock`, or set `AI_PROVIDER=mock` on the production environment for the session only and redeploy. Do not do this during the live demo.
2. The mock provider answers from fixtures with about 300 ms delay and reaches the stop state in 5 questions on the bakery request.
3. If a question stalls for more than 10 seconds, press **Skip this question** and continue.
4. If the whole app is down, show the recorded run (video or screenshots in the submission package) and the exports from `fixtures/mockBriefs/bakery.json`.

## Rehearse on production checklist

- [ ] Full 3-minute run on production, timed with a stopwatch, at least twice.
- [ ] Full 10-minute run on production, once end to end.
- [ ] Every beat in the tables above clicked on the production build, not a dev server.
- [ ] `AI_PROVIDER` on production is the intended value for the demo, and the fallback has been checked.
- [ ] Browser zoom at 100%, window at least 1280 px wide; mobile layout checked at 375 px.
- [ ] Clear localStorage before each run so the bakery brief starts from the fixture.
- [ ] No request text appears in the browser console or in any error report during the run.
- [ ] Hand-off files downloaded and opened once to confirm they match the brief.
- [ ] Someone other than the presenter has watched one run and flagged anything confusing.
