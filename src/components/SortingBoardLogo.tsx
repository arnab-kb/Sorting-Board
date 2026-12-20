export function SortingBoardLogo() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="sb-logo-svg"
    >
      <rect x="2.75" y="2.75" width="10" height="10" rx="2.5" fill="#191816" />
      <rect x="2.75" y="15.25" width="10" height="10" rx="2.5" fill="#191816" />
      <rect x="15.25" y="15.25" width="10" height="10" rx="2.5" fill="#191816" />
      <rect
        x="15.25"
        y="2.75"
        width="10"
        height="10"
        rx="2.5"
        fill="#C85A32"
        className="sb-snap-tile"
      />
    </svg>
  );
}
