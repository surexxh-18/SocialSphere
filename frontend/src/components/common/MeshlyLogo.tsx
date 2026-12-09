import React from 'react';

export function MeshlyLogoMark({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      fill="none"
      className={`meshly-mark ${className}`}
    >
      <g className="meshly-network">
        <path className="meshly-network-line" d="M50 14 81 36" />
        <path className="meshly-network-line" d="M81 36 69 75" />
        <path className="meshly-network-line" d="M69 75 31 75" />
        <path className="meshly-network-line" d="M31 75 19 36" />
        <path className="meshly-network-line" d="M19 36 50 14" />
        <path className="meshly-network-line" d="M50 14 69 75" />
        <path className="meshly-network-line" d="M50 14 31 75" />
        <path className="meshly-network-line" d="M19 36 69 75" />
        <path className="meshly-network-line" d="M81 36 31 75" />
        <circle className="meshly-network-node" cx="50" cy="14" r="6" />
        <circle className="meshly-network-node" cx="81" cy="36" r="6" />
        <circle className="meshly-network-node" cx="69" cy="75" r="6" />
        <circle className="meshly-network-node" cx="31" cy="75" r="6" />
        <circle className="meshly-network-node" cx="19" cy="36" r="6" />
      </g>
    </svg>
  );
}
