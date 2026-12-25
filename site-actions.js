// Registers this page's operations with the agent runtime. Each one wraps what the page's own
// buttons use, so agents and people follow the same rules.
import { App } from "./js/app.js";
import { heard } from "./js/heard.js";
import { ALL, look } from "./js/duties.js";
import { DRILL_KINDS, TROUBLES } from "./js/drill.js";
import { MONEY } from "./js/extras.js";
import { Reads, placeSchema, rangeSchema, timeSchema } from "./js/reads.js";

const empty = { type: "object", properties: {}, additionalProperties: false };
const trip = () => App.page.trip;

/** The page's own trip fills in whatever a "what if" question leaves out. */
function withTrip(definition, read) {
  return {
    ...definition,
    description: `${definition.description} On this page, anything left out is taken from the trip on the page.`,
    inputSchema: { ...definition.inputSchema, required: [] },
    execute: read,
  };
}

function mixed(args) {
  const base = trip().asArguments();
  if (args.place !== undefined || args.latitude !== undefined) { delete base.place; delete base.latitude; delete base.longitude; }
  if (args.leave !== undefined && args.back === undefined) {
    const { clock, plan } = trip(), start = clock.read(args.leave);
    if (start !== null) base.back = clock.local(start + plan.back - plan.leave);
  }
  return { ...base, ...args };
}

class SiteActions {
  static registerActions(actions) {
    let refused = "";
    // The visitor pressed "Ask the whole crew" for the trip they see. In a test, an agent swapped it for another day first.
    const busy = () => (App.page.crew?.wanted ? { ok: false, reason: "The visitor asked the crew about the trip already on the page. Change nothing. Call crew_chief." } : null);
    actions.register({
      name: "get_trip",
      description: "Read this page: the time now at the harbour, the trip, the answer with every reason, which hour the 3D sea is showing, and whether a past cyclone is being replayed. Call it before answering about the trip on the page, and again in each turn that needs it: the visitor can also change the page.",
      effect: "read",
      inputSchema: empty,
      execute: async () => { await App.page.ready; return App.page.getState(); },
    });
    actions.register({
      name: "set_trip",
      description: "Put the visitor's trip on the page and check it. Call it when they say where, when or in what boat they want to go. Send everything in one call, and leave out what they did not say. Moving only the start keeps the length of the trip. Can be undone. Returns the answer with every reason, or ok false with a reason and no change.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, properties: { ...placeSchema(), leave: timeSchema("When the boat leaves."), back: timeSchema("When it is back."), ...rangeSchema() } },
      execute: async (args) => {
        await App.page.ready;
        if (busy()) return busy();
        const result = await App.page.change(args), sent = JSON.stringify(args), again = sent === refused;
        refused = result?.ok === false ? sent : "";
        // A model can send the same refused values until its steps run out, and then never answer.
        return again && refused ? { ...result, reason: `${result.reason} These same values were refused before. Do not call this again: tell the visitor what is missing.` } : result;
      },
    });
    actions.register({
      name: "undo_change",
      description: "Undo the last change to the trip, whoever made it. Call it only when the visitor asks.",
      effect: "write",
      inputSchema: empty,
      execute: () => trip().undo(),
    });
    actions.register({
      name: "show_sea",
      description: "Move the page's 3D sea to one time in the forecast, so the visitor can see it. Changes only the view, not the trip.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, required: ["time"], properties: { time: timeSchema("The moment to show.") } },
      execute: ({ time }) => { App.page.stop(); return trip().lookAt(time); },
    });
    actions.register({
      name: "replay_cyclone",
      description: "Replay Cyclone Murasu off Chennai with the forecasts kept from 1 to 4 November 2026, or go back to today's sea. The visitor's own trip is kept and comes back. Returns the page as it then is.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, required: ["on"], properties: { on: { type: "boolean", description: "True to replay the cyclone, false for today's sea." } } },
      execute: async ({ on }) => { await App.page.ready; if (busy()) return busy(); await App.page.replay(on); return App.page.getState(); },
    });
    actions.register({
      name: "make_shore_link",
      description: "Make a link to this trip for someone waiting on shore, and show it on the page. It sends nothing: the visitor sends the link. The link only shows the trip and the expected return time. It never alerts anyone. Call it only when they ask to share the trip. If the family must be alerted when the boat is late, use open_shore_watch.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, properties: { name: { type: "string", maxLength: 40, description: "The name the visitor gave for the link. Leave it out if they gave none." } } },
      execute: async (args) => { await App.page.ready; const made = await App.page.makeShoreLink(args); return made?.ok === false ? made : { ...made, alerts_the_family: false, tell_the_visitor: "The link is on the page. Send it yourself. It shows your trip and when you should be back, but it does not alert anyone. For an alarm if you are late, use Shore Watch." }; },
    });
    actions.register({
      name: "open_sos",
      description: "Open the page's SOS sheet, with the Coast Guard's number, a message for the family and the phone's position. Call it at once when anyone may be in danger at sea, before any other tool. It calls nobody and sends nothing: the visitor does that. It never returns the family's numbers or the position.",
      effect: "write",
      inputSchema: empty,
      execute: () => App.page.openSos(),
    });
    actions.register({
      name: "set_language",
      description: "Show the page in Tamil or English. Call it when the visitor writes in the other language or asks for it.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, required: ["language"], properties: { language: { type: "string", enum: ["ta", "en"], description: "ta for Tamil, en for English." } } },
      execute: ({ language }) => App.page.setLanguage(language),
    });
    actions.register({
      name: "open_shore_watch",
      description: "Open Shore Watch on the page, where the visitor can choose that the family's phones sound an alarm by themselves if the boat is not back in time. If no family is set up yet, it opens that form instead. Use it when the person asks how the family would know if they do not come back, or will be past the phone signal. It switches nothing on and sends nothing: the visitor does that. It never returns the family's names or numbers.",
      effect: "write",
      inputSchema: empty,
      execute: async () => { await App.page.ready; return App.page.openShoreWatch(); },
    });
    // The board over the sea shows the checked words next to each agent.
    const shown = (name, result) => { App.page.crew?.heard(name, result); return result; };
    // While the whole crew works, every lookout reads the trip on the page. In a test, an agent made up a date for one of them.
    const onPage = (args) => (App.page.crew?.sent ? {} : args);
    // Asked with no values, a tool reads the trip on the page and answers in the page's language only, so no agent has to choose or translate.
    const spoken = (args, r) => {
      if (Object.keys(args || {}).length || !r?.ready_text?.tamil) return r;
      if (App.page.words.language !== "ta") return { ...r, language: "English", ready_text: r.ready_text.english };
      return { ok: r.ok, answer: r.answer, past_cyclone: r.past_cyclone, language: "Tamil", ready_text: r.ready_text.tamil };
    };
    actions.register({
      name: "crew_report",
      description: "Read one side of the trip on the page, for a lookout on the crew: the wind, the waves, the sky (thunder, mist and cyclones), the light, the boat, what to carry, the sea border with Sri Lanka, how wrong the forecast has been here lately (record), or the heat and drinking water. Works for today's sea and for the replayed cyclone. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["duty"], properties: { duty: { type: "string", enum: ALL, description: "The one thing this lookout watches." } } },
      execute: async ({ duty }) => {
        await App.page.ready;
        const t = trip();
        if (App.page.asking || !t.result?.ok) return { ok: false, reason: "There is no checked trip on the page yet." };
        const r = await look(duty, t.facts()), tamil = App.page.words.language === "ta";
        if (!r.ok) return r;
        // Words in the visitor's language only, so a lookout has nothing to translate.
        return shown(duty, { ...r, language: tamil ? "Tamil" : "English", ready_text: tamil ? r.ready_text.tamil : r.ready_text.english });
      },
    });
    const amount = (r) => ({ type: "number", minimum: r.min, maximum: r.max, description: `${r.text} Only if the person said it.` });
    // A value the visitor never said is left out, and the agent is told so.
    const left = (r, unsaid) => (unsaid.length ? { ...r, left_out: unsaid, left_out_because: "The visitor did not say these. The site left them out. Do not repeat your guess." } : r);
    const begun = (args) => { const r = App.page.crew.bench.practise(args); if (r.ok) App.page.helper?.bubble("bot", App.page.crew.bench.asked()); return r; };
    const radioWords = ({ kind, ...rest }) => { const { kept, unsaid } = heard(rest, App.page.messages); return left(App.page.crew.bench.radio({ kind, ...kept }), unsaid); };
    actions.register({
      name: "trip_cost",
      description: "Work out the fuel and money for the trip on the page from the person's own numbers, and what waiting for the next better time costs. Shows it on the page. With a number missing, it opens the form on the page and says which one. It never changes the answer about going.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, properties: Object.fromEntries(Object.entries(MONEY).map(([k, r]) => [k, amount(r)])) },
      execute: async (args) => { await App.page.ready; const { kept, unsaid } = heard(args, App.page.messages); return left(App.page.crew.bench.cost(kept), unsaid); },
    });
    actions.register({
      name: "radio_words",
      description: "Show on the page exactly what to say on a marine radio in one kind of trouble, set in the trip on the page, for learning on land. It sends nothing and calls nobody. Never use it when the trouble is really happening: that is open_sos.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, required: ["kind"], properties: { kind: { type: "string", enum: Object.keys(TROUBLES), description: "The trouble." }, boat_name: { type: "string", maxLength: 40, description: "Only if the person said it." }, people: { type: "integer", minimum: 1, maximum: 60, description: "People on board. Only if the person said it." } } },
      execute: async (args) => { await App.page.ready; return App.page.danger ? { ok: false, reason: "The person says this is happening now.", tell_the_visitor: App.page.openSos().tell_the_visitor } : radioWords(args); },
    });
    actions.register({
      name: "practise_emergency",
      description: "Start a pretend emergency on the page, set in the visitor's own trip: a story, then three questions with answers A, B and C. The page asks every question and marks every answer itself, so this returns only a line to say. It calls nobody.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, properties: { kind: { type: "string", enum: DRILL_KINDS, description: "Which emergency, only if the visitor named one. Leave it out and the site picks one that fits the trip." } } },
      execute: async (args) => { await App.page.ready; return App.page.danger ? { ok: false, reason: "The person says this is happening now.", tell_the_visitor: App.page.openSos().tell_the_visitor } : begun(args); },
    });
    const live = (read) => async (args) => { await App.page.ready; return trip().storm ? { ok: false, reason: "The page is replaying a past cyclone. Go back to today's sea first." } : App.page.asking && args.leave === undefined ? { ok: false, reason: "There is no trip on the page yet. Give the place and both times." } : read(mixed(args)); };
    actions.register(withTrip(Reads.harboursDefinition(), live(Reads.harbours)));
    const now = live((args) => Reads.engineStops(args)), drift = async (given) => {
      await App.page.ready;
      const args = onPage(given);
      const t = trip(), past = t.storm && t.forecast ? { ok: true, clock: t.clock, place: t.place, trip: t.full(), forecast: t.forecast } : null;
      return spoken(args, shown("drift", await (past ? Reads.engineStops({}, past) : now(args))));
    };
    actions.register(withTrip(Reads.engineDefinition(), async (args) => (App.page.danger ? { ok: false, reason: "The person says this is happening now. Give no drift estimate.", tell_the_visitor: App.page.openSos().tell_the_visitor } : drift(args))));
    actions.register(withTrip(Reads.checkDefinition(), async (given) => { await App.page.ready; const args = onPage(given); return spoken(args, shown("check", trip().storm ? { past_cyclone: true, ...App.page.getState().check } : await Reads.check(mixed(args)))); }));
    actions.register(withTrip(Reads.timesDefinition(), async (args) => {
      await App.page.ready;
      if (trip().storm) return { ok: false, reason: "The page is replaying a past cyclone. Go back to today's sea first." };
      const { leave, back, ...rest } = mixed(args);
      return Reads.times({ trip_hours: (trip().plan.back - trip().plan.leave) / 3600, ...rest });
    }));
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
