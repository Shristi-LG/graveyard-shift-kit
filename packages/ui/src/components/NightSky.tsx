// Fixed pseudo-random positions, so the sky looks the same on every render.
const STARS = Array.from({ length: 70 }, (_, i) => ({
  left: (i * 61.8) % 100,
  top: (i * 37.7) % 65,
  size: 1 + (i % 3) * 0.7,
  delay: (i % 9) * 0.45,
}));

/** Decorative moonlit background with drifting fog. */
export function NightSky() {
  return (
    <div className="gsk-sky" aria-hidden="true">
      {STARS.map((star, i) => (
        <span
          key={i}
          className="gsk-star"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            height: star.size,
            animationDelay: `${star.delay}s`,
          }}
        />
      ))}
      <div className="gsk-moon" />
      <div className="gsk-fog" style={{ bottom: '-8vh' }} />
      <div className="gsk-fog" style={{ bottom: '18vh', animationDelay: '-20s' }} />
    </div>
  );
}
