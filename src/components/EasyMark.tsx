import React, { useState } from 'react';

interface EasyMarkProps {
  className?: string;
  size?: number;
}

export const EASYAI_LOGO_URL = '/assets/aistudio/image_21892265_b4844829.png';

export const EasyMark: React.FC<EasyMarkProps> = ({ className = '', size = 28 }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-lg bg-gradient-to-br from-[#1D4ED8] to-[#06B6D4] flex items-center justify-center text-white font-semibold select-none shrink-0 ${className}`}
        aria-hidden="true"
      >
        <span style={{ fontSize: Math.max(11, Math.round(size * 0.5)) }}>E</span>
      </div>
    );
  }

  return (
    <img
      src={EASYAI_LOGO_URL}
      alt="EasyAI"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      style={{ width: size, height: size }}
      className={`rounded-[22%] object-cover shrink-0 ${className}`}
    />
  );
};

export function getTimeGreeting(name?: string): string {
  const hour = new Date().getHours();
  let base = 'Good evening';
  if (hour < 12) base = 'Good morning';
  else if (hour < 17) base = 'Good afternoon';

  const trimmed = name?.trim();
  return trimmed ? `${base}, ${trimmed}` : base;
}
