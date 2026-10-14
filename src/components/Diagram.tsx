import { useId, useState } from "react";
import { field as dimensions } from "../field";
import type { Play } from "../model";
type Point = { x: number; y: number };
interface Props {
  goal?: boolean;
  point?: Point | null;
  onPick?: (p: Point) => void;
  events?: (Pick<Play, "id" | "field_x" | "field_y" | "result"> &
    Partial<Pick<Play, "goal_x" | "goal_y" | "type">>)[];
  heat?: boolean;
  compact?: boolean;
}
export function Diagram({
  goal = false,
  point,
  onPick,
  events = [],
  heat = false,
  compact = false,
}: Props) {
  const [cursor, setCursor] = useState<Point>({ x: 0.5, y: 0.5 });
  const filter = useId().replace(/:/g, "");
  const w = goal ? 300 : dimensions.length * dimensions.scale,
    h = goal ? 300 : 360;
  return (
    <svg
      className={`diagram ${goal ? "goal" : "field"} ${compact ? "compact" : ""}`}
      viewBox={`0 0 ${w} ${h}`}
      role={onPick ? "button" : "img"}
      tabIndex={onPick ? 0 : undefined}
      aria-label={
        onPick
          ? `${goal ? "Goal" : "Field"} location. Tap to select, or use arrow keys and Enter.`
          : `${goal ? "Goal placement" : "Field shot"} map`
      }
      onClick={(e) => {
        if (!onPick) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const p = {
          x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
        };
        setCursor(p);
        onPick(p);
      }}
      onKeyDown={(e) => {
        if (!onPick) return;
        if (
          [
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "ArrowDown",
            "Enter",
            " ",
          ].includes(e.key)
        )
          e.preventDefault();
        if (e.key === "Enter" || e.key === " ") onPick(cursor);
        else
          setCursor((p) => ({
            x: Math.max(
              0,
              Math.min(
                1,
                p.x +
                  (e.key === "ArrowLeft"
                    ? -0.025
                    : e.key === "ArrowRight"
                      ? 0.025
                      : 0),
              ),
            ),
            y: Math.max(
              0,
              Math.min(
                1,
                p.y +
                  (e.key === "ArrowUp"
                    ? -0.025
                    : e.key === "ArrowDown"
                      ? 0.025
                      : 0),
              ),
            ),
          }));
      }}
    >
      <defs>
        <filter id={filter}>
          <feGaussianBlur stdDeviation="15" />
        </filter>
      </defs>
      <rect
        width={w}
        height={h}
        rx={goal ? 4 : 0}
        fill={goal ? "var(--goal-bg)" : "var(--field-bg)"}
      />
      {goal ? (
        <g stroke="var(--diagram-line)" strokeWidth="1">
          <path d="M50 0V300M100 0V300M150 0V300M200 0V300M250 0V300M0 50H300M0 100H300M0 150H300M0 200H300M0 250H300" />
          <path
            d="M3 297V3H297V297"
            stroke="var(--accent)"
            strokeWidth="6"
            fill="none"
          />
        </g>
      ) : (
        <g
          data-testid="field-lines"
          fill="none"
          stroke="var(--field-line)"
          strokeWidth="1.8"
          strokeLinecap="butt"
        >
          <rect x="0" y="0" width={w} height={h} />
          {dimensions.restraining.map((x) => (
            <path key={x} d={`M${x * 6} 0V${h}`} />
          ))}
          <path d={`M${dimensions.midfield * 6} 0V${h}`} />
          {dimensions.wingY.map((y) => (
            <g key={y}>
              <path
                d={`M0 ${y * 6}H${35 * 6}M${75 * 6} ${y * 6}H${w}M${45 * 6} ${y * 6}H${65 * 6}`}
              />
            </g>
          ))}
          {dimensions.goals.map((x) => (
            <g key={x}>
              <circle cx={x * 6} cy={30 * 6} r={dimensions.creaseRadius * 6} />
              <path
                d={`M${x * 6} ${(30 - dimensions.goalWidth / 2) * 6}v${dimensions.goalWidth * 6}`}
                strokeWidth="3"
              />
            </g>
          ))}
          <path d="M327 177L333 183M327 183L333 177" />
        </g>
      )}
      {events.map((e) => {
        const x = goal ? e.goal_x : e.field_x,
          y = goal ? e.goal_y : e.field_y;
        if (typeof x !== "number" || typeof y !== "number") return null;
        return (
          <circle
            key={e.id}
            cx={x * w}
            cy={y * h}
            r={heat ? 30 : 6}
            fill={
              heat
                ? "#777777"
                : e.result === "goal"
                  ? goal
                    ? "var(--ink)"
                    : "var(--field-line)"
                  : e.result === "save"
                    ? "#777777"
                    : "var(--card)"
            }
            stroke={
              heat ? undefined : goal ? "var(--ink)" : "var(--field-line)"
            }
            strokeWidth={heat ? 0 : 1}
            opacity={heat ? 0.23 : 0.9}
            filter={heat ? `url(#${filter})` : undefined}
          >
            <title>
              {e.type} · {e.result ?? ""}
            </title>
          </circle>
        );
      })}
      {onPick && (
        <g
          className="keyboard-cursor"
          stroke={goal ? "var(--accent)" : "var(--field-line)"}
          strokeWidth="2"
        >
          <path
            d={`M${cursor.x * w - 10} ${cursor.y * h}h20M${cursor.x * w} ${cursor.y * h - 10}v20`}
          />
        </g>
      )}
      {point && (
        <g>
          <circle
            cx={point.x * w}
            cy={point.y * h}
            r="13"
            fill={goal ? "var(--accent)" : "var(--field-line)"}
            opacity=".18"
          />
          <circle
            cx={point.x * w}
            cy={point.y * h}
            r="6"
            fill={goal ? "var(--accent)" : "var(--field-line)"}
            stroke="var(--card)"
            strokeWidth="2"
          />
        </g>
      )}
    </svg>
  );
}
