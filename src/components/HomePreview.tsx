import { useState } from "react";
import { demoData } from "../demo";
import { Diagram } from "./Diagram";

/** Uses the same fictional recording generator and field renderer as the tracker. */
export function HomePreview() {
  const [sample] = useState(demoData);
  const [goalsOnly, setGoalsOnly] = useState(false);
  const shots = sample.events.filter((event) => event.type === "shot");
  const goals = shots.filter((event) => event.result === "goal");
  const visible = goalsOnly ? goals : shots;
  return (
    <section className="sample-recording" aria-label="Sample game preview">
      <div className="sample-heading">
        <span>Sample recording</span>
        <span>Fictional data</span>
      </div>
      <h2>
        Westfield <span>vs.</span> Riverside
      </h2>
      <div className="sample-counts">
        <p>
          <strong>{sample.events.length}</strong> tagged plays
        </p>
        <p>
          <strong>{shots.length}</strong> shots
        </p>
        <p>
          <strong>{goals.length}</strong> goals tagged
        </p>
      </div>
      <div className="sample-map-heading">
        <h3>Shot locations</h3>
        <button
          className="sample-filter"
          aria-pressed={goalsOnly}
          onClick={() => setGoalsOnly((current) => !current)}
        >
          {goalsOnly ? "Show all shots" : "Show goals only"}
        </button>
      </div>
      <Diagram compact events={visible} />
      <p className="sample-map-note" role="status">
        Showing {visible.length} {goalsOnly ? "goals" : "shots"}. Filled markers
        indicate goals or saves.
      </p>
      <table className="sample-timeline">
        <caption>Recent tagged shots</caption>
        <thead>
          <tr>
            <th scope="col">Period / clock</th>
            <th scope="col">Player</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {shots
            .slice(-3)
            .reverse()
            .map((event) => {
              const player = sample.players.find(
                (p) => p.id === event.player_id,
              );
              return (
                <tr key={event.id}>
                  <td>
                    Q{event.period} · {event.clock}
                  </td>
                  <td>
                    #{player?.number} {player?.name}
                  </td>
                  <td>{event.result}</td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <p className="sample-footnote">
        A preview of the tracker. Tagged totals are not a final score.
      </p>
    </section>
  );
}
