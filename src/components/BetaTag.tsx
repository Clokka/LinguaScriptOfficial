// "Beta · in testing" next to the logo, and the line that says what that means.
// One file, so both can be reworded or taken off everywhere at once.
export const BetaTag = ({ className = "" }: { className?: string }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold leading-tight opacity-80 ${className}`}>
    Beta · in testing
  </span>
);

export const BetaNote = ({ className = "" }: { className?: string }) => (
  <p className={`text-center text-sm leading-relaxed ${className}`}>
    LinguaScript is still early, so you may find small mistakes. If you do,{" "}
    <a href="mailto:rowan@linguascript.co.uk?subject=LinguaScript%20mistake" className="underline">please tell us</a>.
  </p>
);
