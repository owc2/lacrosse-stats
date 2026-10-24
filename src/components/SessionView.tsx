import { ArrowRight } from "lucide-react";
import { useData } from "../store";
import { sessionKind, type SessionKind } from "../model";
import { Tracker } from "./Tracker";
import { Setup } from "./Setup";
export function SessionView({
  kind,
  id,
  onSelect,
  onInsights,
  onRosters,
}: {
  kind: SessionKind;
  id: string;
  onSelect: (id: string) => void;
  onInsights: () => void;
  onRosters: () => void;
}) {
  const data = useData(),
    sessions = data.games.filter((g) => sessionKind(g) === kind),
    practice = kind === "practice";
  const selected = sessions.some((g) => g.id === id) ? id : sessions.at(-1)?.id;
  if (!selected)
    return <Setup kind={kind} onGame={onSelect} onRosters={onRosters} />;
  return (
    <>
      <div className="game-picker">
        <label>
          {practice ? "Current practice" : "Current game"}
          <select
            aria-label={practice ? "Current practice" : "Current game"}
            value={selected}
            onChange={(e) => onSelect(e.target.value)}
          >
            {sessions.map((g) => (
              <option key={g.id} value={g.id}>
                {practice ? "" : "vs. "}
                {g.opponent} · {g.date}
              </option>
            ))}
          </select>
        </label>
        <button className="text-button" onClick={onInsights}>
          {practice ? "Practice stats & downloads" : "Stats & downloads"}
          <ArrowRight size={16} />
        </button>
      </div>
      <Tracker key={selected} gameId={selected} />
    </>
  );
}
