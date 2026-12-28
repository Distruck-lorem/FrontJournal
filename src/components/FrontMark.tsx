export function FrontMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 38 32"
      fill="currentColor"
      className="fj-mark"
    >
      <path d="M12 2H38L34 9H17L6.5 29H0Z" />
      <path d="M18 13H31L27 20H14Z" />
      <path d="M12 23H20L16.5 29H9Z" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="fj-wordmark">
      <FrontMark />
      <span>
        Front<span>Journal</span>
      </span>
    </span>
  );
}

// The same paths form the wordmark and the opening sequence.
export function JournalIntro() {
  return (
    <button
      type="button"
      className="fj-intro"
      aria-label="Lewati intro"
      onClick={(e) => {
        e.currentTarget.hidden = true;
      }}
    >
      <div className="fj-intro-field" />
      <div className="fj-intro-lockup">
        <FrontMark />
        <span>
          Front<span>Journal</span>
        </span>
      </div>
    </button>
  );
}

export function SignalWave() {
  return (
    <svg
      viewBox="0 0 720 144"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="fj-signal"
    >
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d={`M-10 ${84 + i * 2} C 150 ${-128 + i * 13} 210 ${237 - i * 6} 392 ${69 - i * 1.55} S 610 ${174 - i * 9} 770 ${46 + i * 4}`}
          stroke="currentColor"
          fill="none"
          strokeWidth={1.15 + i * 0.028}
          strokeDasharray="0.1 7"
          strokeLinecap="round"
          opacity={0.2 + 0.75 * Math.sin((i * Math.PI) / 24)}
        />
      ))}
    </svg>
  );
}
