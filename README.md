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
- **Asks first.** The page opens with a few questions: where from, when, back when, which boat. Nothing is guessed.
- **Treats silence as the alarm.** Before leaving, the boat switches on Shore Watch. If nobody presses "I am back" by the time they set, the family's phones sound the siren by themselves, even if the boat's phone is dead, drowned or far out of range. [How it works](#when-there-is-no-signal).
- **Sounds an alarm on the family's phones.** Each person opens their own link once. After that, one press in SOS sounds a siren, shows where the boat is, and tells the boat who has seen it. The Android app opens a red screen over the lock screen at full volume. This needs the relay below.
- **Shows what changed.** After a question, or a move of the time bar, every value that changed blinks without disappearing. The chat opens only when someone asks for the detailed review.
- **Shows its agents at work.** "Ask the whole crew" opens a board over the sea, where 19 agents light up as they are called and speak. With no AI account, the same button shows all eleven lookouts' own checks of your trip, marked as made without AI, and "Watch the crew at work" plays back a real recorded run.
- **Answers with nothing to set up.** Karai's own helper answers in the chat with no AI, no account and no cost. People with an AI account can hand the chat to the crew.

## The crew

Nineteen agents. Each has one job and only the tools for that job.

| Agent | Job | Can change |
| --- | --- | --- |
| `karai_guide` | Talks to the person, works the page and calls the agents a question needs. Opens SOS at once if someone may be in danger | The trip on the page. Changes to it can be undone |
| `crew_chief` | Sends all eleven lookouts and puts their reports together | Nothing |
| `wind_watcher`, `wave_watcher`, `sky_watcher`, `light_keeper`, `boat_checker`, `kit_packer` | Lookouts. Each reads one side of the trip and cannot hear the others | Nothing |
| `drift_watcher` | Lookout. Estimates where the wind and current would carry the boat if its engine stopped | Nothing |
| `border_keeper` | Lookout. How close the trip, or a dead engine's drift, comes to the sea border with Sri Lanka, from the points in the 1974 and 1976 agreements | Nothing |
| `record_keeper` | Lookout. Checks the forecast itself: how far it missed here in the last 7 days, and what the same miss would do to this trip | Nothing |
| `heat_keeper` | Lookout. How hot it will feel, and the drinking water each person needs | Nothing |
| `safety_watch` | Lookout, "the doubter". Checks the trip again and looks only for reasons not to go | Nothing |
| `sea_forecaster` | Finds better times and compares trips | Nothing |
| `harbour_scout` | Checks the same trip from up to three harbours nearby | Nothing |
| `family_helper` | Opens a shore link or Shore Watch for the person to send or start | Opens a window on the page. It sends and switches on nothing |
| `money_keeper` | What the trip costs in fuel, and what waiting really costs, from the person's own numbers | The money form on the page |
| `radio_helper` | Shows the exact words for a distress call, in English and Tamil, to learn on land | The radio words on the page. It sends nothing |
| `drill_master` | Starts a pretend emergency set in the person's own trip. The page asks and marks the questions | The practice on the page. It calls nobody |

```
you ── karai_guide ── crew_chief ──┬─ wind_watcher
              │                    ├─ wave_watcher
              │                    ├─ sky_watcher
              │                    ├─ light_keeper
              │                    ├─ boat_checker
              │                    ├─ drift_watcher
              │                    ├─ kit_packer
              │                    ├─ border_keeper
              │                    ├─ record_keeper
              │                    ├─ heat_keeper
              │                    └─ safety_watch
              └── sea_forecaster, harbour_scout, family_helper,
                  money_keeper, radio_helper, drill_master
```

A simple question goes to one agent. The whole crew is called only when someone asks for it.

**The board is not an animation.** `js/crew.js` listens to the runtime's own trace events, so a card lights up only when that agent is really called. The recorded run in `data/crew-murasu.json` holds the same events from a real run, with its date and AI model.

**The page keeps agents from making things up.** In tests, one agent filled in a fuel price nobody gave, one made up a boat's name, and one wrote its own emergency questions. Now the page looks for each number and name in the visitor's own messages and leaves out the rest (`js/heard.js`), and it asks and marks every practice question itself. If an AI's Tamil comes out broken, the page takes it away and shows its own checked words.

**The limits check the crew.** After the agents speak, the site compares their words with its set limits and shows both. If the visitor then changes the trip, the board says that its reports belong to the old one. While the crew works, every lookout reads the trip on the page: in a test, an agent made up a date for one of them. In one test a small model skipped every lookout and made up all eight reports, saying "you can go" in a cyclone. Now, if no lookout reported, or the agents are less careful than the rules, the site strikes the answer out and says not to use it (`judge` in `js/duties.js`).

**The answer never comes from AI.** It comes from fixed rules in `js/checks.js`. Agents can explain it, but no action lets them change it. Every result also carries the site's own sentences in both languages, because in testing a small model wrote broken Tamil on its own.

## Call it from another agentic website

Add this to an agent's `tools`, and `https://saikrishnanr12.github.io` to `allowed_peers`:

```
https://saikrishnanr12.github.io/karai/karai
```

Any site can use four read-only checks: `check_trip`, `find_good_times`, `compare_harbours` and `if_engine_stops`. A fishing cooperative, a harbour or a news site can answer its own visitors with them. They take a listed harbour or any position at sea, and cannot see or change a visitor's trip here.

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

**SOS does not call or text by itself.** No web page can. It opens the phone's own dialler and messages, already filled in, and the person presses call or send. That needs a phone signal, and the family alarm needs internet, so the page also names VHF channel 16, satellite units (Nabhmitra and DAT) and flares. It has not been tried in a real emergency or with the Coast Guard.

## When there is no signal

A phone cannot reach the shore from deep sea. No website or app can change that. To call for help from there, a boat needs a satellite unit such as India's [Nabhmitra](https://ddindia.co.in/2026/07/one-lakh-fishing-vessels-to-be-fitted-with-transponders-developed-by-isro-soon/) or [DAT-SG](https://www.isro.gov.in/Second_Generation_DistressAlertTransmitter.html), and Karai says so. What Karai adds is a way for help to start **without any message from the boat**:

1. **Shore Watch.** While there is still a signal, the boat's phone leaves a sealed trip plan and a time with the relay. If "I am back" does not arrive by then, the relay sends the alarm itself. The Android app also keeps the time on the family's phone, so it sounds there even if that phone has lost its own internet.
2. **Where to look first.** The family's page opens the sealed plan and imagines 300 boats like theirs with a dead engine, each stopping at a different moment of the trip. It moves them with the forecast wind and current, and draws where they would be now, in 3 hours and in 6 hours.
3. **Boat to boat.** SOS becomes a code on the screen. Another boat's phone camera reads it with no internet, and passes the alarm to the family when that phone next has a signal.
4. **With the phone alone.** SOS flashes in Morse code on the screen, and the way home is given as a direction and a distance from GPS, which needs no signal.

The drift follows published measurements of small open skiffs in the tropical Pacific, which moved at [about 4 to 8 percent of the wind speed](https://www.sciencedirect.com/science/article/abs/pii/S0141118713001004). It is an estimate. The coast is a straight line in it, and it has not been compared with a real search. The Coast Guard has better tools, and the page tells the family to give them the facts.

### Compared with what exists

| | Works from deep sea with no phone signal | Needs someone on the boat to act in the emergency | Extra device | Says where to look if the boat is silent |
| --- | --- | --- | --- | --- |
| Nabhmitra, DAT-SG (ISRO) | Yes, by satellite. **Better than Karai for calling help** | Yes, for its SOS | Yes | Gives a position while it works |
| [SafeTrx](https://www.nsri.org.za/2015/02/free-app-safetrx-for-smart-phones/) and similar trip apps | Warns contacts when a trip is overdue | No, for overdue trips | No | Last known track and plan |
| [SARAT](https://services.incois.gov.in/portal/osf/sarat.jsp) (INCOIS) | Not an alarm | Someone on shore enters the details | No | Yes, in more detail than Karai |
| Mesh messengers such as Meshtastic | Only while other radios are in range | Yes | Usually | No |
| Government cell broadcast | Only near a phone tower | Does not apply: it warns people, and cannot carry a boat's SOS | No | No |
| **Karai** | The alarm goes off on shore because the boat is silent | No, if Shore Watch was on | No | Yes, straight away, as a first estimate |

Each part exists somewhere. In our search we did not find one tool that joins them: silence sets off the family's siren, and the same alarm already shows where to look. We cannot prove that nobody has built it.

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
| `js/drift.js` | Where a boat with a dead engine may have drifted |
| `js/signal.js`, `carry.html` | What works with no signal: the way home, the light, the code for another boat |
| `android/` | The alarm app for the family's Android phones |
| `js/sos.js`, `sw.js` | SOS, and the copy of the page kept on the phone for use offline |
| `js/trip.js` | The trip. Buttons, voice and agents all go through it |
| `js/sea/` | The 3D sea, sky and boat |

## The family alarm

A closed page can only be woken by a server, so `relay/` holds a small Cloudflare Worker that fits the free plan. It never sees who is in danger or where: the browser seals each alarm with AES-GCM, using a key that travels only after the `#` of the family link. The relay sees a random id, the kind of message, when it was sent and each phone's push address. It rings closed phones again every 30 seconds for up to ten minutes, until someone answers.

No page can raise a phone's volume or open itself, so Android phones get a small app, `app/karai-alarm.apk`. When the alarm comes it lights the phone, opens a red screen over the lock screen, turns the alarm volume to the top and sounds until someone presses "I have seen it". Then it puts the volume back. It uses its own siren and Karai's name, so that nobody mistakes it for a government alert. It is plain Java with no libraries (37 KB), and `android/build.sh` builds it with the Android SDK alone. It is not on Google Play, so Android asks before installing it.

It was tested on an emulated Pixel with Android 17: locked with a PIN, on Do Not Disturb, and in airplane mode. A locked real phone has not been confirmed yet, and some makers stop apps in the background to save battery. On other phones the page itself sounds the siren while it is open, and sends a notification when it is closed. On an iPhone, notifications need the page to be added to the Home Screen first, which has not been tested.

The live site uses its own copy of this relay. To run your own: deploy `relay/` with `wrangler deploy`, store a P-256 private key as the secret `PUSH_PRIVATE_KEY`, and put the relay's address and the public key into `SETTINGS` in `js/alarm.js`. While `SETTINGS` is empty, the page hides the alarm and everything else works.

## Privacy

There are no accounts and no tracking. Family numbers for SOS stay on the phone. The agents and other websites have no way to read them, and the position goes only into the message the person sends. Checking a trip sends a position to Open-Meteo, and the list of cyclones comes from GDACS. If you use the agents, your messages and the trip go to the AI provider you choose, and your key stays in your browser. Voice uses your browser's own speech service, which may send the sound to its maker.

## Credits

- Forecasts, past forecasts and heat: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, from ECMWF, NOAA, DWD and Météo-France. Cyclones: [GDACS](https://www.gdacs.org/).
- Sea border: the India and Sri Lanka agreements of 1974 and 1976, checked against [Marine Regions](https://www.marineregions.org/). It is for planning, not for steering.
- Order of a radio call: [UK Maritime and Coastguard Agency](https://www.gov.uk/government/publications/gmdss-sea-areas-and-procedures-for-small-boat-users/gmdss-vhf-dsc-procedures-for-small-boat-users). Drinking water in heat: [OSHA](https://www.osha.gov/heat-exposure/water-rest-shade).
- Agent runtime in `runtime/`: Cognizant AI Lab, Apache 2.0, used unchanged.
- The shape of the crew: one leader and several agents with one viewpoint each, from the "Six Thinking Hats" network in [neuro-san-studio](https://github.com/cognizant-ai-lab/neuro-san-studio) (Apache 2.0). Fixed rules checking an AI's last words: [VoyageGuard](https://github.com/wenboxia/VoyageGuard) (MIT). Ideas only, no code was copied.
- `vendor/three/`: three.js, MIT. Import paths were edited.
- Tone curve: AgX by Troy Sobotka, in the form by Benjamin Wrensch, MIT.
- `fonts/`: Anek Tamil, SIL Open Font License.
- The boat was made in Blender for this project.
- Built in December 2026 with help from AI tools: Claude Code for the build, Codex for a code review, and NVIDIA Nemotron for live tests of the agents.
