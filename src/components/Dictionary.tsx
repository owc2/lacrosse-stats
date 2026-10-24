export function Dictionary() {
  const terms = [
    [
      "Saving events",
      "Choose the player and event details, then press Save event. Selecting a result or tapping a location does not save. Clear selection discards the draft; Undo removes the last saved event.",
    ],
    [
      "Ground ball",
      "A player gains possession of a loose ball on the ground. Credit the player who gains possession, once per recovery; no shot or field location is required.",
    ],
    [
      "Turnover / caused turnover",
      "Turnover: your player loses possession to the other team. Caused turnover: your defender directly causes the opponent to lose possession. Credit these separately; one does not automatically create the other.",
    ],
    [
      "Assist",
      "A pass directly contributing to a teammate’s awarded goal, credited to the passer. Record manually; a goal does not automatically create an assist.",
    ],
    [
      "Faceoff won / lost",
      "Record one outcome per faceoff for your faceoff player, based on which team gains possession. Ground balls are tagged separately. Faceoff percentage is wins divided by wins plus losses.",
    ],
    [
      "Clear successful / failed",
      "Record one outcome per clear attempt, credited to the responsible player you select. Successful: your team carries or passes the ball into its offensive half and retains possession. Failed: possession is lost before completing the clear. Do not duplicate one attempt across several players.",
    ],
    [
      "Penalty",
      "An assessed penalty credited to the penalized player. This counter tracks penalty occurrences, not penalty minutes or serving time. Game stats are available only in game tracking, not practice.",
    ],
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
      "Field and goal coordinates are normalized from 0 to 1, left to right (x) and top to bottom (y). Attack goes toward the right-hand goal on this diagram; normalize ends when teams switch. Goal placement is viewed by the shooter. For misses and posts, tag the closest point on the goal face and use the result to describe the outcome. Period and game clock are set manually. Video time is captured when the field location is tapped or a game stat is selected; if no video time has been selected, it is captured on Save.",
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
