// Karl Knows mark: a Golden Gate tower rising out of drifting fog bands
// ("Karl" is SF's nickname for its fog), with an International Orange sun behind.
export default function Logo({ size = 40, animated = true, className = "" }) {
  const id = "kk" + size;
  return (
    <svg className={"kk-logo " + (animated ? "anim " : "") + className} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Karl Knows">
      <defs>
        <linearGradient id={id + "sun"} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB36B" />
          <stop offset="1" stopColor="#E8471C" />
        </linearGradient>
        <linearGradient id={id + "fog"} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#DCE6EE" stopOpacity="0" />
          <stop offset=".25" stopColor="#EEF3F7" stopOpacity=".95" />
          <stop offset=".75" stopColor="#EEF3F7" stopOpacity=".95" />
          <stop offset="1" stopColor="#DCE6EE" stopOpacity="0" />
        </linearGradient>
        <clipPath id={id + "clip"}><circle cx="60" cy="60" r="56" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}clip)`}>
        <rect width="120" height="120" fill="#13283A" />
        <circle cx="60" cy="66" r="34" fill={`url(#${id}sun)`} />
        {/* bridge tower */}
        <g fill="#C8371A">
          <rect x="44" y="20" width="7" height="90" rx="1" />
          <rect x="69" y="20" width="7" height="90" rx="1" />
          <rect x="44" y="30" width="32" height="5" />
          <rect x="44" y="50" width="32" height="5" />
          <rect x="44" y="70" width="32" height="5" />
        </g>
        <path d="M-4 30 Q 47 70 47.5 22 M120 30 Q 73 70 72.5 22" stroke="#C8371A" strokeWidth="2" fill="none" />
        {/* fog bands */}
        <g className="fog">
          <rect className="f1" x="-30" y="76" width="120" height="9" rx="4.5" fill={`url(#${id}fog)`} />
          <rect className="f2" x="30" y="89" width="110" height="9" rx="4.5" fill={`url(#${id}fog)`} />
          <rect className="f3" x="-10" y="102" width="130" height="12" rx="6" fill={`url(#${id}fog)`} />
        </g>
      </g>
      <circle cx="60" cy="60" r="56" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="1.5" />
    </svg>
  );
}
