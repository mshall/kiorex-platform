import { firstPaintFonts } from './ssr-renderer';

describe('first-paint font preloads', () => {
  it('preload the Arabic and the Latin body faces, nothing heavier', () => {
    const files = ['/_p/assets/plex-arabic-400-CyU-ddYS.woff2', '/_p/assets/plex-arabic-700-x.woff2', '/_p/assets/plus-jakarta-sans-400-AbC.woff2', '/_p/assets/plus-jakarta-sans-600-z.woff2'];
    expect(firstPaintFonts(files)).toEqual(['/_p/assets/plex-arabic-400-CyU-ddYS.woff2', '/_p/assets/plus-jakarta-sans-400-AbC.woff2']);
  });
});
