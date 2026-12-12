/* Phone or computer. A mouse alone is not enough: Firefox on Android says its pointer is fine (seen on the test phone, 11 Dec 2026),
   so phones and tablets are also told apart by what the browser says it runs on. Where there is no screen to ask (unit tests),
   it counts as a computer. */
export const onComputer = (): boolean => typeof matchMedia !== 'function' || (matchMedia('(pointer: fine)').matches && !/Android|iPhone|iPad|iPod/.test(navigator.userAgent)
  && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)));

/* phones and tablets with touch */
export const onPhone = (): boolean => !onComputer();
