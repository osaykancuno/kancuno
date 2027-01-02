/** a picture of 4096 px takes more memory than a phone gives to one page: there it is not offered */
export const smallDevice = () => window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700
