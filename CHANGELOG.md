# Changelog

All notable changes to mesk (مسك). The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [0.8.0] - 2026-12-18

### Added
- **Pi payments (User-to-App)**, one voluntary support payment, in the standard two
  phases. The app shows the amount the server will check, calls `Pi.createPayment` with
  the app's metadata marker, and counts a payment only after the server has completed it
  with Pi. Cancel, failure and a missing Pi Browser each have their own plain message in
  all five languages, and nothing ever reports a payment that did not happen.
- `server/payments.mjs`: the `/approve` and `/complete` calls to Pi with the Server API
  Key, and the checks around them. Before approving and again before completing, the
  payment is read back from Pi and its amount, its metadata and its state are verified;
  a completion also needs Pi's own verified transaction and the same txid the browser
  sent. Payments stay off, answering `not_configured`, until `PI_API_KEY` is set.
- `js/payments.js` and the `#/support` screen: the amount, what the payment is (and is
  not), the button, and the outcome. Reached from settings.
- `POST`/`GET /api/pi`, served by the same shared handler as `/api/tutor` on the Node
  server, Vercel and Netlify. The three adapters now route every API path through one
  `createApi()` in `server/tutor.mjs`, so no entry point holds a rule of its own.
- `test/payments.test.mjs` (the server, against a stub Pi API) and `test/pay.test.mjs`
  (the app, against a fake SDK and a fake server).

### Changed
- Pi sign-in now asks for the `payments` scope and wires Pi's unfinished-payment
  callback, which completes a payment left over from an earlier visit.
- `settings.piNote` no longer says payments are a later stage.

## [0.7.1] - 2026-12-18

### Added
- **A contact address on the legal pages**: the privacy and terms pages now end with the
  app's contact address as a `mailto:` link, in every language. The address lives once in
  `js/config.js` (`contact.email`) and the screen renders it, so it is not translated and
  there is one place to change it. It is marked left-to-right inside the Arabic pages.

### Changed
- The contact line in all five packs no longer says "the address on the app's listing": it
  now leads into the address the page shows.

## [0.7.0] - 2026-12-18

### Added
- **تقرير ولي الأمر (parent report)**: the last seven days in plain numbers a parent can
  read: days studied, rounds, questions answered, correct answers, the subject to work
  on, and a short line on what helps. Built on the phone from the exercise log; no
  request and no AI, because the numbers say more than a written summary would.
- **French and Spanish** language packs, complete and with the same keys as the others,
  added the way the README documents: one file each plus one import line.
- **Pi Sign-In** in `js/pi.js`: `Pi.init` and `Pi.authenticate(['username'])`, the SDK
  loaded from Pi's host only inside Pi Browser, and a signed-in state showing the Pi
  username with a sign-out. Declining, a missing SDK or a failure all leave the app
  fully usable. No payments, and no token kept.
- **Privacy and terms pages** as real routes (`#/privacy`, `#/terms`), in every
  language: what stays on the device, what goes to the AI provider, the free tier's data
  use, what a parent can see, and the Pi sign-in. Linked from settings.
- `test/packs.test.mjs`: all five packs carry the same keys and the same placeholders,
  and the legal pages say what they must say. `test/pi.test.mjs`: the Pi seam with a fake
  SDK, including decline, failure and no-SDK.

### Changed
- The Content-Security-Policy now allows `https://sdk.minepi.com` for scripts and
  `https://api.minepi.com` for connections, on all three deployments. Those are the only
  outside hosts the app ever contacts.
- The navigation hides the two legal routes, which are reached from settings and from the
  portal's URLs.

## [0.6.0] - 2026-12-18

### Added
- One shared handler, `server/tutor.mjs`: validation, limits, the daily cap, the
  provider calls and the security headers now live in one module, and three thin entry
  points use it - `server/server.mjs` (plain Node), `api/tutor.mjs` (Vercel) and
  `netlify/functions/tutor.mjs` (Netlify). No request logic is repeated in an entry
  point, and a test fails if any appears there.
- `vercel.json`: the function's settings, the security headers, and the same public
  file allowlist the Node server applies, with a 404 for everything else.
- `netlify.toml` plus `netlify/edge-functions/guard.mjs`: the same allowlist as code,
  using the shared `isPublic` rule, and the security headers on every response.
- `test/deploy.test.mjs`: the three entry points answer the same request the same way,
  the entry points hold no logic of their own, and both platforms allow and refuse
  exactly what the Node server does.

### Changed
- The README has deployment sections for both platforms, and says plainly that the rate
  counters are best effort in serverless because instances do not share memory, with
  Google's own quota as the real backstop.

## [0.5.0] - 2026-12-18

### Added
- **المراجعة (review)**: the student uploads a PDF or photographs pages, and gets a
  summary, flashcards and a short quiz. Pages are prepared in the browser: a PDF is
  rendered to page images by a bundled reader, a photo is shrunk the same way a
  question photo is. The page count and the total weight are capped in the app and
  again on the server, progress is shown page by page, and the daily cap or a size
  limit each has its own translated message.
- The server accepts a list of page images (`images`); the single `image` field still
  works for the question screen.
- **تقدمي (progress)**: strengths and weaknesses per subject with the real numbers
  behind them, the study streak in days, motivational points, and a subject to start
  from. Local only: no request and no AI.
- `js/review.js` and `js/progress.js` hold the logic as pure functions, so both are
  tested without a browser.
- `vendor/pdf.min.mjs` and `vendor/pdf.worker.min.mjs` (pdf.js 4.10.38, Apache-2.0),
  loaded only when a PDF is picked. `vendor/` is on the static allowlist.
- `aiPrompt.review`, `review.*`, `progress.*` in all three languages, plus a labelled
  sample pack for demo mode.

### Changed
- The review screen in demo mode shows a sample clearly marked as a sample; it never
  claims to have read the file.

### Notes
- Reading a PDF needs the served app. In the single-file build the reader is not
  present, so the screen asks for photos instead of failing silently.

## [0.4.0] - 2026-12-18

### Added
- The network address is counted as well as the device, and the tighter of the two
  limits governs. A client that throws its device id away no longer gets a fresh
  budget, and the address limit is deliberately wider than the device limit because
  many students share one mobile carrier address.
- `TRUST_PROXY`: with it on, the real client address is read from the first entry of
  `X-Forwarded-For`; with it off, the header is ignored entirely.
- `DAILY_REQUEST_CAP`: one budget for the whole server, counted from local midnight.
  When it is used up the server answers `daily_cap` with the reset time, and the app
  falls back to demo mode with a sentence in the student's language that says when the
  questions return.
- After the provider answers 429, the server stops calling it for
  `PROVIDER_COOLDOWN_SECONDS` instead of retrying into a rate-limited key.
- `GET /api/tutor` now reports the active limits, so an operator can read them without
  the source.

### Changed
- Defaults suit the free tier: 3 requests a minute per device, 12 per address, 15 a day
  for the whole server, against the provider's 5 a minute and 20 a day.
- A test for each of the above, including that the shipped defaults stay under the
  provider's free tier.

## [0.3.2] - 2026-12-18

### Changed
- The English display name is lowercase `mesk`. The Arabic name stays مسك and comes
  from the language packs, one `app.name` key per language; nothing in the code or the
  assets writes the name itself any more.
- The tutor's system prompt introduces itself by that name, taken from the pack.
- The page title, the manifest and the icon label no longer carry a baked-in name.

### Removed
- The one-time migration that read the app's earlier working name from device storage.
  A device that still holds that profile starts fresh once.

## [0.3.1] - 2026-12-18

### Added
- The app asks for a model of its own: `config.ai.model` is `gemini-4-hydrogen`, so a
  host with only a key works without setting anything else. The server's `AI_MODEL`
  wins when it is set, so an operator can change models without touching the app.
- The server accepts Gemini's OpenAI-compatible base URL
  (`https://generativelanguage.googleapis.com/v1beta/openai`). With the `/openai`
  suffix it speaks the compatibility layer; without it, Gemini's own API.
- `server/.env.example` and the README now carry the exact provider values (provider,
  base URL, model) and the free tier's limits: 5 requests a minute and 20 a day, so a
  public launch needs billing enabled or another provider.

### Changed
- A key is the only thing the server requires to be configured. The model may come
  from `AI_MODEL` or from the app; `GET /api/tutor` reports the configured model name.
- The default provider is `gemini`, matching the shipped model.

### Fixed
- The server's header comment still carried the app's first working name.

## [0.3.0] - 2026-12-18

### Changed
- The app is named مسك in Arabic and Mesk in English, to match the mesk.pi domain.
  It is one value per language pack (`app.name`), plus the page title, the manifest,
  the icon label, the README and the server's startup line.
- On-device storage keys are now `mesk.profile.v1` and `mesk.device.v1`. A profile
  saved by an earlier build is read once and carried over, so nobody loses their
  setup.

### Added
- `test/` with two suites run by `node --test`: the server contract (health, a valid
  answer, size limits, rate limit per device, static allowlist, hardening headers)
  and the client logic (demo tutor shape, exercise parsing, fallback policy, prompt
  language, and a scan proving no key or provider address reaches the app).
- `package.json` with `start` and `test` scripts, `LICENSE`, `CHANGELOG.md`,
  `.gitignore`, and a README covering local run, environment, deployment, the Pi
  portal steps and the security posture.
- The static server now serves an allowlist of public paths only. Before this,
  `server/.env` was reachable at `/server/.env`, which would have exposed the AI key.
- Security headers on every response: Content-Security-Policy, nosniff,
  X-Frame-Options, Referrer-Policy.

### Removed
- Dead code: an unused `isRtl` helper and `num` formatter in `js/i18n.js`, the unused
  `shrunk` flag from the image helper, an unused subscription mechanism in
  `js/state.js`, an export that only its own module used, and two CSS classes left
  over from the stage 1 settings form.

## [0.2.0] - 2026-12-18

### Added
- `server/server.mjs`: one small Node server that serves the app and answers
  `POST /api/tutor`, holding the provider key in `AI_API_KEY` only. No dependencies.
- Request limits per device, per message, per thread and per image, with error codes
  the app translates.
- Automatic demo fallback when the server is unreachable or has no key, with a notice
  on screen.
- Conversation history: the last 10 messages travel with each request.
- Real image reading: the photo is downscaled in the browser before it is sent.
- The exercises screen: five generated multiple-choice questions per round, difficulty
  that follows the student's streaks, a why panel after a wrong answer, the result
  screen, and a handoff into the tutor with the question prefilled.
- Exercise levels and round history stored on the device for the progress screen.

### Changed
- Gemini is now a server-side provider choice (`AI_PROVIDER=gemini`); the client-side
  provider function is gone, so the browser never talks to a provider.
- Prompts state the explanation language with its code, and keep Latin digits.

## [0.1.0] - 2026-12-18

### Added
- The language system: Arabic (Egyptian and Modern Standard) plus English, each in its
  own file, with direction, font and numerals following the language.
- Interface language and explanation language as separate choices.
- Onboarding: language, explanation language, stage, grade and subjects.
- Ask the tutor: typed or photographed question, an explanation revealed step by step,
  a small check question after each step, "بسّط أكتر" and "مثال تاني", a polite refusal
  for off-topic questions, and an honest "not sure".
- A demo tutor so every screen works with no key, and a labelled demo mode.
- Installable shell: manifest, icons, and a network-first service worker.
