import React from 'react';

type DemoPlatform = 'alipay' | 'wechat';

interface Copy {
  alipayHint: string;
  wechatComingSoon: string;
  wechatHint: string;
}

const COPY: Record<'zh' | 'en', Copy> = {
  zh: {
    alipayHint: '支付宝扫码，真机预览',
    wechatComingSoon: '申请中',
    wechatHint: '微信 AppID 审核中，即将开放',
  },
  en: {
    alipayHint: 'Scan with Alipay to preview on device',
    wechatComingSoon: 'Coming soon',
    wechatHint: 'WeChat AppID under review — opening soon',
  },
};

/** Opens the「流式渲染器」Alipay mini program (appId 2021007132680179). */
const ALIPAY_QR_SIZE = 33;
const ALIPAY_QR_PATH =
  'M0 0h7v1h-7zM13 0h2v1h-2zM16 0h4v1h-4zM21 0h3v1h-3zM26 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h4v1h-4zM17 1h1v1h-1zM20 1h2v1h-2zM26 1h1v1h-1zM32 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h1v1h-1zM10 2h2v1h-2zM13 2h1v1h-1zM15 2h1v1h-1zM17 2h2v1h-2zM22 2h1v1h-1zM24 2h1v1h-1zM26 2h1v1h-1zM28 2h3v1h-3zM32 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h1v1h-1zM11 3h2v1h-2zM14 3h3v1h-3zM19 3h3v1h-3zM26 3h1v1h-1zM28 3h3v1h-3zM32 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h1v1h-1zM10 4h1v1h-1zM12 4h1v1h-1zM15 4h1v1h-1zM17 4h2v1h-2zM21 4h2v1h-2zM24 4h1v1h-1zM26 4h1v1h-1zM28 4h3v1h-3zM32 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h3v1h-3zM15 5h3v1h-3zM20 5h3v1h-3zM24 5h1v1h-1zM26 5h1v1h-1zM32 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM24 6h1v1h-1zM26 6h7v1h-7zM8 7h2v1h-2zM11 7h2v1h-2zM15 7h1v1h-1zM21 7h1v1h-1zM24 7h1v1h-1zM0 8h1v1h-1zM2 8h5v1h-5zM9 8h1v1h-1zM12 8h2v1h-2zM15 8h3v1h-3zM22 8h1v1h-1zM24 8h1v1h-1zM26 8h5v1h-5zM2 9h1v1h-1zM5 9h1v1h-1zM9 9h1v1h-1zM12 9h1v1h-1zM14 9h1v1h-1zM16 9h1v1h-1zM19 9h3v1h-3zM23 9h1v1h-1zM25 9h3v1h-3zM29 9h1v1h-1zM31 9h2v1h-2zM4 10h1v1h-1zM6 10h1v1h-1zM8 10h1v1h-1zM11 10h2v1h-2zM15 10h2v1h-2zM18 10h1v1h-1zM21 10h1v1h-1zM24 10h1v1h-1zM28 10h1v1h-1zM30 10h2v1h-2zM2 11h3v1h-3zM7 11h1v1h-1zM12 11h1v1h-1zM14 11h2v1h-2zM21 11h1v1h-1zM27 11h1v1h-1zM29 11h2v1h-2zM3 12h1v1h-1zM5 12h2v1h-2zM15 12h1v1h-1zM18 12h1v1h-1zM21 12h1v1h-1zM23 12h1v1h-1zM25 12h3v1h-3zM1 13h1v1h-1zM7 13h3v1h-3zM11 13h2v1h-2zM14 13h3v1h-3zM20 13h2v1h-2zM23 13h2v1h-2zM30 13h1v1h-1zM32 13h1v1h-1zM2 14h7v1h-7zM11 14h3v1h-3zM17 14h3v1h-3zM22 14h1v1h-1zM24 14h1v1h-1zM26 14h2v1h-2zM30 14h2v1h-2zM0 15h1v1h-1zM2 15h4v1h-4zM11 15h1v1h-1zM16 15h1v1h-1zM19 15h3v1h-3zM26 15h2v1h-2zM29 15h3v1h-3zM4 16h1v1h-1zM6 16h1v1h-1zM8 16h1v1h-1zM17 16h1v1h-1zM19 16h2v1h-2zM22 16h1v1h-1zM24 16h1v1h-1zM28 16h1v1h-1zM30 16h1v1h-1zM0 17h1v1h-1zM3 17h2v1h-2zM7 17h1v1h-1zM10 17h3v1h-3zM14 17h1v1h-1zM16 17h2v1h-2zM19 17h2v1h-2zM23 17h1v1h-1zM26 17h1v1h-1zM31 17h2v1h-2zM0 18h1v1h-1zM6 18h4v1h-4zM13 18h3v1h-3zM17 18h1v1h-1zM20 18h1v1h-1zM22 18h1v1h-1zM24 18h1v1h-1zM26 18h1v1h-1zM29 18h3v1h-3zM4 19h2v1h-2zM9 19h5v1h-5zM15 19h4v1h-4zM24 19h1v1h-1zM26 19h6v1h-6zM1 20h1v1h-1zM3 20h1v1h-1zM6 20h2v1h-2zM10 20h2v1h-2zM14 20h3v1h-3zM20 20h3v1h-3zM29 20h1v1h-1zM0 21h1v1h-1zM2 21h1v1h-1zM4 21h2v1h-2zM7 21h4v1h-4zM12 21h1v1h-1zM15 21h1v1h-1zM18 21h1v1h-1zM24 21h2v1h-2zM27 21h1v1h-1zM32 21h1v1h-1zM0 22h1v1h-1zM6 22h2v1h-2zM9 22h1v1h-1zM13 22h1v1h-1zM15 22h2v1h-2zM20 22h1v1h-1zM22 22h5v1h-5zM29 22h3v1h-3zM0 23h1v1h-1zM5 23h1v1h-1zM8 23h2v1h-2zM11 23h3v1h-3zM15 23h1v1h-1zM18 23h1v1h-1zM21 23h2v1h-2zM25 23h2v1h-2zM28 23h4v1h-4zM0 24h1v1h-1zM2 24h1v1h-1zM6 24h1v1h-1zM8 24h3v1h-3zM12 24h6v1h-6zM22 24h7v1h-7zM31 24h1v1h-1zM8 25h1v1h-1zM10 25h1v1h-1zM12 25h1v1h-1zM16 25h1v1h-1zM18 25h7v1h-7zM28 25h1v1h-1zM30 25h1v1h-1zM32 25h1v1h-1zM0 26h7v1h-7zM12 26h4v1h-4zM18 26h1v1h-1zM20 26h2v1h-2zM23 26h2v1h-2zM26 26h1v1h-1zM28 26h1v1h-1zM30 26h2v1h-2zM0 27h1v1h-1zM6 27h1v1h-1zM8 27h2v1h-2zM12 27h2v1h-2zM20 27h5v1h-5zM28 27h5v1h-5zM0 28h1v1h-1zM2 28h3v1h-3zM6 28h1v1h-1zM8 28h2v1h-2zM15 28h1v1h-1zM18 28h2v1h-2zM21 28h1v1h-1zM24 28h5v1h-5zM31 28h2v1h-2zM0 29h1v1h-1zM2 29h3v1h-3zM6 29h1v1h-1zM8 29h3v1h-3zM13 29h4v1h-4zM20 29h4v1h-4zM28 29h3v1h-3zM32 29h1v1h-1zM0 30h1v1h-1zM2 30h3v1h-3zM6 30h1v1h-1zM8 30h1v1h-1zM10 30h2v1h-2zM18 30h2v1h-2zM23 30h1v1h-1zM26 30h1v1h-1zM30 30h1v1h-1zM0 31h1v1h-1zM6 31h1v1h-1zM9 31h1v1h-1zM12 31h2v1h-2zM16 31h1v1h-1zM19 31h3v1h-3zM26 31h1v1h-1zM30 31h1v1h-1zM0 32h7v1h-7zM8 32h1v1h-1zM10 32h1v1h-1zM12 32h1v1h-1zM14 32h1v1h-1zM16 32h2v1h-2zM19 32h1v1h-1zM22 32h1v1h-1zM24 32h2v1h-2zM27 32h1v1h-1zM29 32h1v1h-1zM31 32h1v1h-1z';

export interface ScanPopoverProps {
  platform: DemoPlatform;
  isEn?: boolean;
}

/**
 * Device-preview QR revealed on hover / keyboard-focus of a Playground platform
 * tab. Alipay opens the live demo mini program; WeChat is still in review, so it
 * renders an explicit locked state instead of a dead QR. The status is announced
 * via aria text (role `tooltip` + `aria-label`), never by color alone.
 */
export default function ScanPopover({ platform, isEn }: ScanPopoverProps) {
  const t = COPY[isEn ? 'en' : 'zh'];

  if (platform === 'alipay') {
    return (
      <div className="xmd-scan-pop" role="tooltip" aria-label={t.alipayHint}>
        <div className="xmd-scan-qr">
          <svg
            viewBox={`-1 -1 ${ALIPAY_QR_SIZE + 2} ${ALIPAY_QR_SIZE + 2}`}
            width="110"
            height="110"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <rect x="-1" y="-1" width={ALIPAY_QR_SIZE + 2} height={ALIPAY_QR_SIZE + 2} fill="#ffffff" />
            <path d={ALIPAY_QR_PATH} fill="#171717" />
          </svg>
        </div>
        <p className="xmd-scan-hint">{t.alipayHint}</p>
      </div>
    );
  }

  return (
    <div className="xmd-scan-pop is-locked" role="tooltip" aria-label={t.wechatHint}>
      <div className="xmd-scan-qr">
        <div className="xmd-scan-placeholder" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
            <rect
              x="5"
              y="10.5"
              width="14"
              height="9.5"
              rx="2"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path
              d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <span className="xmd-scan-badge">{t.wechatComingSoon}</span>
      </div>
      <p className="xmd-scan-hint">{t.wechatHint}</p>
    </div>
  );
}
