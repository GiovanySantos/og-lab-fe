import { UnavailableLabel } from './UnavailableLabel';

/** Profile slot of the top bar; plain text until authentication and the profile exist (NAV-02). */
export function ProfilePlaceholder() {
  return (
    <div className="flex items-center gap-2 text-green-gray">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-8"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="10" r="3.25" />
        <path d="M6.5 18.5c1.2-2.1 3.2-3.25 5.5-3.25s4.3 1.15 5.5 3.25" />
      </svg>
      <UnavailableLabel label="Perfil" />
    </div>
  );
}
