// The four checks this site shares with every other agentic website. They run in a hidden frame
// that has no page, so they cannot see or change anyone's trip.
import { Reads } from "../js/reads.js";

const shared = { availability: "bridge", callerOrigins: ["*"] };

export function registerActions(actions) {
  actions.register({ ...Reads.checkDefinition(), ...shared });
  actions.register({ ...Reads.timesDefinition(), ...shared });
  actions.register({ ...Reads.harboursDefinition(), ...shared });
  actions.register({ ...Reads.engineDefinition(), ...shared });
}
