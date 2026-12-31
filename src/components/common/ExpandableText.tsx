import { useState } from 'react';

export interface ExpandableTextProps {
  readonly text: string;
  readonly maxLength?: number;
  readonly className?: string;
}

export function ExpandableText({
  text,
  maxLength = 240,
  className = '',
}: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const needsClamp = text.length > maxLength;

  if (!needsClamp) {
    return <span className={`safe-wrap ${className}`}>{text}</span>;
  }

  const displayed = expanded ? text : `${text.slice(0, maxLength).trimEnd()}…`;

  return (
    <span className={`safe-wrap ${className}`}>
      {displayed}{' '}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="inline font-medium text-[var(--fs-link)] underline underline-offset-2 hover:text-[var(--fs-navy)] cursor-pointer"
      >
        {expanded ? 'Show less' : 'Show full text'}
      </button>
    </span>
  );
}
