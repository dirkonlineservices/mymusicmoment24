import React, { useState } from "react";
import { OCCASION_IDS, OCCASION_LABELS, OCCASION_LABELS_DE } from "../lib/agentOffer";

/**
 * Declarative WebMCP tool "start_song_order" (toolname/tooldescription attributes).
 * Rendered by React so it stays in the live DOM after createRoot() replaces the
 * server-rendered shell. Submitting only preselects the occasion in the configurator;
 * it never orders or pays.
 */
export default function WebMcpOrderForm({ language, onSelectOccasion }) {
  const de = language !== "en";
  const labels = de ? OCCASION_LABELS_DE : OCCASION_LABELS;
  const [occasion, setOccasion] = useState(OCCASION_IDS[0]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const chosen = String(data.get("anlass") || occasion);
    const valid = OCCASION_IDS.includes(chosen);
    if (valid) onSelectOccasion(chosen);
    // WebMCP: when an agent submitted the form, hand it a result instead of navigating
    if (e.nativeEvent?.agentInvoked && typeof e.nativeEvent.respondWith === "function") {
      e.nativeEvent.respondWith(
        Promise.resolve(
          valid
            ? `Song configurator opened with occasion "${chosen}". The user enters genre, names and story and checks out themselves.`
            : `Unknown occasion. Use one of: ${OCCASION_IDS.join(", ")}`
        )
      );
    }
  };

  return (
    <form
      action={de ? "/" : "/en"}
      method="get"
      onSubmit={handleSubmit}
      toolname="start_song_order"
      tooldescription="Opens the MyMusicMoment24 song configurator with the chosen occasion preselected. The user then enters genre, names and story and checks out themselves. Does not place an order."
      className="flex flex-col sm:flex-row sm:items-center gap-2"
    >
      <label htmlFor="webmcp-anlass" className="text-slate-400">
        {de ? "Anlass für deinen Song" : "Occasion for your song"}
      </label>
      <select
        id="webmcp-anlass"
        name="anlass"
        required
        value={occasion}
        onChange={(e) => setOccasion(e.target.value)}
        toolparamdescription={`Occasion of the song: ${OCCASION_IDS.join(", ")}`}
        className="bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2"
      >
        {OCCASION_IDS.map((id) => (
          <option key={id} value={id}>
            {labels[id]}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold transition"
      >
        {de ? "Song gestalten" : "Create song"}
      </button>
    </form>
  );
}
