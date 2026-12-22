export const THEME_KEY = 'priora.mode';

/** Runs before first paint so a saved dark mode never flashes light. */
export const THEME_SCRIPT =
  `try{if(localStorage.getItem('${THEME_KEY}')==='dark')` +
  `document.documentElement.dataset.mode='dark'}catch{}`;
