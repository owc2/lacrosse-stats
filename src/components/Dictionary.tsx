export function Dictionary() {
  const terms = [
    [
      "Shot",
      "An intentional attempt to score, including goals, goalkeeper saves, misses, blocks, and posts. Record one event per attempt.",
    ],
    [
      "Dodge",
      "An intentional move by the ball carrier to create separation or beat a defender. Tag the location where the move begins. Beat defender is an optional yes/no outcome.",
    ],
    [
      "Pick",
      "A screen set to obstruct a defender and create space for a teammate. Tag the screener, at the screen’s location.",
    ],
    [
      "On the run",
      "A shot released while the shooter is moving, rather than from a planted stance. Use this category in preference to the release style when movement is the defining characteristic.",
    ],
    [
      "Overhand / sidearm / underhand",
      "Overhand: release above the shoulder. Sidearm: lateral release around shoulder or waist height. Underhand: upward release from below the waist.",
    ],
    [
      "Goal",
      "The ball crosses the goal line inside the goal and the score is awarded.",
    ],
    [
      "Save",
      "The goalkeeper stops a shot that would otherwise enter the goal. Count as a shot on goal.",
    ],
    ["Miss", "A shot passes outside the goal without being saved or blocked."],
    [
      "Block",
      "A field defender stops or deflects the attempt before it reaches the goalkeeper or goal.",
    ],
    [
      "Post",
      "The attempt hits the goal frame without scoring. If it hits the frame and goes in, record Goal.",
    ],
    [
      "Situation",
      "Even: equal on-field strength. Man-up: your team has a player advantage. Man-down: your team has a player disadvantage. The reference is always your team, including on defense.",
    ],
    [
      "Defensive involvement",
      "Select your defender for a shot against, dodge defended, or pick defended. An optional opponent jersey identifies the attacker. Defensive events do not add to the defender’s offensive stats.",
    ],
    [
      "Coordinates & time",
      "Field and goal coordinates are normalized from 0 to 1, left to right (x) and top to bottom (y). Attack goes toward the right-hand goal on this diagram; normalize ends when teams switch. Goal placement is viewed by the shooter. For misses and posts, tag the closest point on the goal face and use the result to describe the outcome. Period and game clock are set manually. Video time is captured when the field location is tapped.",
    ],
    [
      "Shooting percentage",
      "Goals ÷ shots × 100. Shots on goal are goals plus saves. A player with no shots displays 0%. These tagging conventions are for this app; agree on them with your coaching staff before a season.",
    ],
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">A SHARED LANGUAGE</span>
          <h1>Keep every tag consistent.</h1>
          <p>A simple reference for the whole coaching staff.</p>
        </div>
      </div>
      <div className="dictionary">
        {terms.map(([term, definition], i) => (
          <section className="card" key={term}>
            <span className="term-number">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div>
              <h2>{term}</h2>
              <p>{definition}</p>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
