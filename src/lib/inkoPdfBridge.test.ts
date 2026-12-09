import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { syncDocumentFontsToIframe } from './inkoPdfBridge';

describe('PDF Editor font sync & flattening regression', () => {
  it('syncs Google Fonts stylesheet links and dynamic custom @font-face rules into iframe', () => {
    const hostDoc = document.implementation.createHTMLDocument('host');
    const iframeDoc = document.implementation.createHTMLDocument('iframe');

    const gfontsLink = hostDoc.createElement('link');
    gfontsLink.rel = 'stylesheet';
    gfontsLink.href = 'https://fonts.googleapis.com/css2?family=Prompt:wght@400;700&display=swap';
    hostDoc.head.appendChild(gfontsLink);

    const otherLink = hostDoc.createElement('link');
    otherLink.rel = 'stylesheet';
    otherLink.href = 'https://example.com/untrusted.css';
    hostDoc.head.appendChild(otherLink);

    const customFontRules: Array<{ type: number; cssText: string }> = [
      {
        type: 5,
        cssText: "@font-face { font-family: 'Anuphan'; src: url('/fonts/anuphan.woff2') format('woff2'); }",
      },
    ];

    Object.defineProperty(hostDoc, 'styleSheets', {
      configurable: true,
      get: () => [
        {
          href: 'https://fonts.googleapis.com/css2?family=Prompt',
          get cssRules() {
            throw new DOMException('Blocked by CORS', 'SecurityError');
          },
        },
        {
          href: 'http://localhost:5173/assets/index.css',
          get cssRules() {
            return customFontRules;
          },
        },
      ],
    });

    syncDocumentFontsToIframe(hostDoc, iframeDoc);

    // 1. Google Fonts link cloned once; non-Google link ignored
    const syncedLinks = iframeDoc.head.querySelectorAll('link[data-luno-synced-font-href]');
    expect(syncedLinks.length).toBe(1);
    expect(syncedLinks[0].getAttribute('href')).toBe(gfontsLink.href);

    // 2. Same-origin @font-face rule synced with resolved absolute URL
    const styleEl = iframeDoc.getElementById('luno-synced-fonts');
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain("font-family: 'Anuphan'");
    expect(styleEl?.textContent).toContain('http://localhost:5173/fonts/anuphan.woff2');

    // 3. Dynamically added custom font updates existing <style id="luno-synced-fonts"> without duplicating <link>
    customFontRules.push({
      type: 5,
      cssText: "@font-face { font-family: 'MyCustomThai'; src: url('data:font/ttf;base64,AAAA') format('truetype'); }",
    });

    syncDocumentFontsToIframe(hostDoc, iframeDoc);

    expect(iframeDoc.head.querySelectorAll('link[data-luno-synced-font-href]').length).toBe(1);
    expect(iframeDoc.getElementById('luno-synced-fonts')?.textContent).toContain("font-family: 'MyCustomThai'");
  });

  it('Inko viewer bundle forwards PointText fontFamily into PDF flatten textRasterizer', () => {
    const bundlePath = path.resolve(process.cwd(), 'public/inko-viewer/assets/index-BJGCP5Nd.js');
    const code = fs.readFileSync(bundlePath, 'utf8');

    // 1. jf forwards fontFamily and fontWeight to textRasterizer
    expect(code).toContain(
      'fontFamily:typeof e.props.fontFamily=="string"?e.props.fontFamily:void 0,fontWeight:e.props.fontWeight'
    );
    // 2. Gf routes non-Helvetica / custom-weight PointText through textRasterizer instead of forcing Helvetica
    expect(code).toContain(
      'if(n.textRasterizer&&(!isGenericHelvetica||isCustomWeight)){await jf(e,t,n,r,i,c,f,u,p,g,y,l,C,null);return}'
    );
    // 3. Canvas rasterizer id uses userFf (e.fontFamily) before fallback fonts
    expect(code).toContain(
      'userFf=typeof e.fontFamily=="string"?e.fontFamily.trim():""'
    );
  });
});
