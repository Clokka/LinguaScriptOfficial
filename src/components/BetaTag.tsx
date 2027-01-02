// "Beta · in testing", next to the logo. One file, so it can be reworded or taken off everywhere at once.
export const BetaTag = ({ className = "" }: { className?: string }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold leading-tight opacity-80 ${className}`}>
    Beta · in testing
  </span>
);
