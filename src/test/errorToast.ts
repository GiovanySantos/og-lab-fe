/** The error toast's text while it is up (`showPopover` sets `data-popover-open` in tests), or `null`. */
export function errorToastText(): string | null {
  const toast = document.querySelector<HTMLElement>('[data-error-toast][data-popover-open]');
  return toast === null ? null : Array.from(toast.querySelectorAll('p'), (line) => line.textContent).join(' ');
}
