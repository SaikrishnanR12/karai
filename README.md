# கரை Karai

**Can my boat go out? An answer in Tamil or English, before you leave the shore.**

Live site: https://saikrishnanr12.github.io/karai/

Fishing is one of the most dangerous jobs in the world. The [FAO](https://www.fao.org/fishing-safety/about/en) puts the deaths at more than 32,000 a year, and a [later study](https://www.pew.org/it/research-and-analysis/issue-briefs/2022/11/more-than-100000-fishing-related-deaths-occur-each-year-study-finds) at more than 100,000. A weather app gives the wind for a district. It does not say whether *this* trip, in *this* boat, at *these* hours fits the forecast.

Karai answers that question for small open boats, starting with 16 harbours in India. *Karai* (கரை) is Tamil for "shore".

It is an [open agentic website](https://github.com/cognizant-ai-labs/agentic-web): the agents run in the visitor's browser, work the page through its own functions, and can be called by other agentic websites.

![Karai with a boat on the forecast sea off Chennai](assets/karai.jpg)

## What it does

- **Answers.** Type or say "Can I go out at 4 tomorrow morning?" in Tamil, English, or Tamil typed in English letters. Karai says *You can go*, *Take care* or *Don't go*, with the reasons.
- **Fits the boat.** The same sea can be fine for one boat and too much for a narrower one.
- **Believes the worst forecast.** It reads four wind forecasts and three wave forecasts, and uses the worst for every hour.
- **Shows the sea.** A 3D sea is built from the wind waves and swell of the hour you pick, with the sun and moon where they will be. The boat has your boat's length and width.
- **Finds a better time**, and says when to start for home if the sea gets worse during the trip.
- **Keeps someone on shore informed.** A shore link shows when the boat is due, whether the forecast got worse, and whom to call if it is late. The trip sits after the `#`, so it is not sent to this site's server.
- **Replays a real cyclone.** See what the forecasts said as Cyclone Murasu passed Chennai in November 2026.
- **Opens SOS.** One red button gives the Coast Guard's number (1554), police, fire and ambulance (112), and a message to the family with the phone's position. It works with no internet once the page has been opened before.
- **Sounds an alarm on the family's phones.** Each person opens their own link once. After that, one press in SOS sounds a siren on their page or sends a notification if it is closed, shows where the boat is, and tells the boat who has seen it. This needs the relay below.
- **Shows what changed.** After a question, the parts of the page that changed glow, and a detailed report is one press away.
- **Answers with nothing to set up.** Karai's own helper answers in the chat with no AI, no account and no cost. People with an AI account can hand the chat to the three agents.

## The agents

| Agent | Job | Can change |
| --- | --- | --- |
| `karai_guide` | Talks to the person and works the page. Opens SOS at once if someone may be in danger | The trip on the page. Changes to it can be undone |
| `sea_forecaster` | Finds better times and compares trips | Nothing |
| `safety_watch` | Checks the trip again without being told the guide's answer | Nothing |

**The answer never comes from AI.** It comes from fixed rules in `js/checks.js`. Agents can explain it, but no action lets them change it. Every result also carries the site's own sentences in both languages, because in testing a small model wrote broken Tamil on its own.

## Call it from another agentic website

Add this to an agent's `tools`, and `https://saikrishnanr12.github.io` to `allowed_peers`:

```
https://saikrishnanr12.github.io/karai/karai
```

Any site can use two read-only checks, `check_trip` and `find_good_times`. A fishing cooperative, a harbour or a news site can answer its own visitors with them. They take a listed harbour or any position at sea, and cannot see or change a visitor's trip here.

## The rules

| Check | Take care | Don't go | Why |
| --- | --- | --- | --- |
| Wind | 29 km/h | 35 km/h | [India's warnings for fishermen](https://rsmcnewdelhi.imd.gov.in/fishermen-warning.php) commonly start at 35 to 45 km/h |
| Gusts | 40 km/h | 50 km/h | Our choice |
| Waves | Highest wave taller than the boat is wide | 2 m, or a steep wave taller than the boat is wide | A breaking wave taller than the boat's width can roll it over, per [UK coastguard agency guidance](https://assets.publishing.service.gov.uk/media/6697d3ba0808eaf43b50d15f/197-070_MCA_Stability_PV.pdf). The other limits are our choice |
| Thunder | One centre, or unstable air | Two centres or more | Our choice |
| Cyclone | Within 1000 km | Within 500 km | Our choice |
| View | 4 km | 1 km | Our choice |

It also says *Take care* when the wind blows against the current, builds quickly or turns, and when the cyclone list cannot be read. If any hour of the trip has no forecast, there is no answer. An answer also expires once the leaving time has passed.

**SOS does not call or text by itself.** No web page can. It opens the phone's own dialler and messages, already filled in, and the person presses call or send. That needs a phone signal, and the family alarm needs internet, so the page also names VHF channel 16, the distress transmitter and flares. It has not been tried in a real emergency or with the Coast Guard.

**Limits.** Karai is not an official warning. It does not know the engine, the load, the crew, or the surf at the river mouth, and forecasts are least reliable close to the shore. No fishing community has tested it yet, and a native speaker should review the Tamil before anyone depends on it.

## Run and test it

Needs Node.js 22 or newer. There is nothing to install.

```shell
npm test
git clone https://github.com/cognizant-ai-labs/agentic-web ../agentic-web
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8090
node ../agentic-web/conformance/check_site.mjs http://localhost:8090/ --local-site
```

After changing `karai.hocon` or `agent-manifest.json`, build again:

```shell
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs karai.hocon --manifest agent-manifest.json
```

| File | What it holds |
| --- | --- |
| `js/checks.js` | The rules. No page, network or AI |
| `js/forecast.js` | Reads the forecasts and keeps the worst of each hour |
| `js/ask.js`, `js/helper.js` | Read a question and answer it without AI |
| `js/alarm.js`, `js/family.js`, `relay/` | The family alarm: the sealed line, the family's page and the relay |
| `js/sos.js`, `sw.js` | SOS, and the copy of the page kept on the phone for use offline |
| `js/trip.js` | The trip. Buttons, voice and agents all go through it |
| `js/sea/` | The 3D sea, sky and boat |

## The family alarm

A closed page can only be woken by a server, so `relay/` holds a small Cloudflare Worker that fits the free plan. It never sees who is in danger or where: the browser seals each alarm with AES-GCM, using a key that travels only after the `#` of the family link. The relay sees a random id, the kind of message, when it was sent and each phone's push address. It rings closed phones again every 30 seconds for up to ten minutes, until someone answers.

No page can raise a phone's volume. The siren uses the full range of the sound file, and the page asks the family to turn the volume up. On an iPhone, notifications need the page to be added to the Home Screen first, which has not been tested.

To switch it on: deploy `relay/` with `wrangler deploy`, store a P-256 private key as the secret `PUSH_PRIVATE_KEY`, and put the relay's address and the public key into `SETTINGS` in `js/alarm.js`. While `SETTINGS` is empty, the page hides the alarm and everything else works.

## Privacy

There are no accounts and no tracking. Family numbers for SOS stay on the phone. The agents and other websites have no way to read them, and the position goes only into the message the person sends. Checking a trip sends a position to Open-Meteo, and the list of cyclones comes from GDACS. If you use the agents, your messages and the trip go to the AI provider you choose, and your key stays in your browser. Voice uses your browser's own speech service, which may send the sound to its maker.

## Credits

- Forecasts: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, from ECMWF, NOAA, DWD and Météo-France. Cyclones: [GDACS](https://www.gdacs.org/).
- Agent runtime in `runtime/`: Cognizant AI Lab, Apache 2.0, used unchanged.
- `vendor/three/`: three.js, MIT. Import paths were edited.
- Tone curve: AgX by Troy Sobotka, in the form by Benjamin Wrensch, MIT.
- `fonts/`: Anek Tamil, SIL Open Font License.
- The boat was made in Blender for this project.
- Built in December 2026 with help from AI tools: Claude Code for the build, Codex for a code review, and NVIDIA Nemotron for live tests of the agents.
