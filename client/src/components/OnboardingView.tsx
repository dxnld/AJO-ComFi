import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Repeat,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { AjoLogo } from './AjoLogo';

interface OnboardingViewProps {
  onStartSignUp: () => void;
  onLogin: () => void;
}

const SlideOneVisual: React.FC = () => (
  <div className="relative w-full max-w-[330px] h-[252px] mx-auto select-none">
    {/* Angled matte background card echoing Photo 1 depth + Photo 2 growth curve */}
    <div
      aria-hidden="true"
      className="absolute -right-2 top-3 w-[190px] rounded-[22px] bg-[#0d1510] border border-white/[0.07] p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] rotate-[7deg] opacity-90"
    >
      <div className="flex items-center justify-between text-[10px] text-[#8ea396]">
        <span>Circle pool</span>
        <span className="text-[#3EB37A] font-semibold">+18.2%</span>
      </div>
      <div className="num text-[14px] font-bold text-[#f3f7f4] mt-0.5">
        ₦412,780
      </div>
      <svg viewBox="0 0 160 44" className="w-full h-10 mt-2">
        <defs>
          <linearGradient id="ajoSpark1" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1f7a4c" />
            <stop offset="65%" stopColor="#3EB37A" />
            <stop offset="100%" stopColor="#c0b0ff" />
          </linearGradient>
        </defs>
        <path
          d="M4 36 C 24 32, 34 18, 56 24 C 76 30, 88 12, 110 16 C 128 20, 140 6, 156 8"
          fill="none"
          stroke="url(#ajoSpark1)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="156" cy="8" r="3" fill="#c0b0ff" />
      </svg>
    </div>

    {/* Main foreground matte donut card inspired by Photo 1 in AJO colors */}
    <div className="relative z-10 w-[238px] rounded-[26px] bg-gradient-to-b from-[#131d17] to-[#0d1510] border border-white/[0.09] p-4 shadow-[0_26px_60px_rgba(0,0,0,0.72)] -rotate-[2deg]">
      <div className="text-[10px] text-[#8ea396] tracking-wide">
        November cycle
      </div>
      <div className="num text-[22px] font-extrabold tracking-tight text-[#f3f7f4] mt-0.5 flex items-baseline gap-0.5">
        <span className="text-[#8ea396] text-[15px] font-semibold">₦</span>
        <span>980,450</span>
        <span className="text-[11px] font-semibold text-[#8ea396] align-top">
          .00
        </span>
      </div>

      <div className="flex items-center justify-center my-2.5">
        <svg width="114" height="114" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="46" fill="none" stroke="#18241d" strokeWidth="18" />
          {/* Emerald main segment */}
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="#3EB37A"
            strokeWidth="20"
            strokeDasharray="112 290"
            strokeDashoffset="0"
            transform="rotate(-90 60 60)"
          />
          {/* Deep pine segment */}
          <circle
            cx="60"
            cy="60"
            r="44"
            fill="none"
            stroke="#1f7a4c"
            strokeWidth="16"
            strokeDasharray="68 290"
            strokeDashoffset="-116"
            transform="rotate(-90 60 60)"
          />
          {/* Soft lilac segment */}
          <circle
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke="#c0b0ff"
            strokeWidth="14"
            strokeDasharray="58 290"
            strokeDashoffset="-188"
            transform="rotate(-90 60 60)"
          />
          {/* Muted neutral slate segment */}
          <circle
            cx="60"
            cy="60"
            r="40"
            fill="none"
            stroke="#2f4137"
            strokeWidth="12"
            strokeDasharray="46 290"
            strokeDashoffset="-248"
            transform="rotate(-90 60 60)"
          />
          <circle cx="60" cy="60" r="22" fill="#0f1913" stroke="rgba(255,255,255,0.06)" />
          <text
            x="60"
            y="64"
            textAnchor="middle"
            className="fill-[#f3f7f4] text-[12px] font-bold"
          >
            75%
          </text>
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-[#8ea396]">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#3EB37A]" />
          <span>Savings</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#c0b0ff]" />
          <span>Payouts</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#1f7a4c]" />
          <span>Covered</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#2f4137]" />
          <span>Reserve</span>
        </div>
      </div>
    </div>

    {/* Floating mini Ajo Savings pill card from Photo 2 */}
    <div className="absolute right-0 bottom-2 z-20 rounded-[18px] bg-[#111c15] border border-[#3EB37A]/30 px-3 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.6)] flex items-center gap-2.5 rotate-[3deg]">
      <div className="w-8 h-8 rounded-full bg-[#3EB37A]/15 border border-[#3EB37A]/40 flex items-center justify-center">
        <Wallet className="w-3.5 h-3.5 text-[#3EB37A]" />
      </div>
      <div>
        <div className="text-[9px] text-[#8ea396]">Ajo Savings</div>
        <div className="num text-[12px] font-bold text-[#f3f7f4]">₦150,000</div>
      </div>
    </div>
  </div>
);

const SlideTwoVisual: React.FC = () => (
  <div className="relative w-full max-w-[330px] h-[252px] mx-auto select-none">
    {/* Back balance card echoing Photo 2 Naira + USDC split */}
    <div
      aria-hidden="true"
      className="absolute left-0 top-1 w-[210px] rounded-[22px] bg-gradient-to-br from-[#115734]/75 to-[#0c4227]/70 border border-white/[0.08] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.55)] -rotate-[6deg]"
    >
      <div className="flex items-center justify-between text-[10px] text-emerald-100/80">
        <span>Total Balance</span>
        <span>Auto-pay</span>
      </div>
      <div className="num text-[15px] font-bold text-white mt-0.5">₦620,450</div>
    </div>

    {/* Main foreground matte activity/score card modeled on Photo 1's 4 860 card */}
    <div className="relative z-10 ml-auto mt-6 w-[258px] rounded-[26px] bg-gradient-to-b from-[#131d17] to-[#0c140f] border border-white/[0.09] p-4 shadow-[0_26px_60px_rgba(0,0,0,0.72)] rotate-[1.5deg]">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.07]">
        <div className="flex items-stretch gap-2.5">
          <span className="w-[3px] rounded-full bg-gradient-to-b from-[#3EB37A] to-[#c0b0ff]" />
          <div>
            <div className="num text-[21px] font-extrabold leading-none text-[#f3f7f4]">
              ₦150,000
            </div>
            <div className="text-[10px] text-[#8ea396] mt-1">
              Scheduled payout · Turn 2
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#c0b0ff]/15 text-[#c0b0ff] text-[10px] font-bold">
          <Repeat className="w-2.5 h-2.5" />
          Auto
        </span>
      </div>

      <div className="mt-2.5 space-y-2">
        {[
          {
            label: 'Ajo Contribution',
            time: 'Today · 4:32 PM',
            amount: '+₦50,000',
            positive: true,
            icon: ArrowDownLeft,
            tone: 'bg-[#3EB37A]/15 text-[#3EB37A]',
          },
          {
            label: 'P2P Repayment',
            time: 'Today · 2:15 PM',
            amount: '-₦25,000',
            positive: false,
            icon: ArrowUpRight,
            tone: 'bg-[#c0b0ff]/15 text-[#c0b0ff]',
          },
          {
            label: 'Cycle Payout',
            time: 'On schedule',
            amount: '+₦150,000',
            positive: true,
            icon: ArrowDownLeft,
            tone: 'bg-[#3EB37A]/15 text-[#3EB37A]',
          },
        ].map((row) => {
          const Icon = row.icon;
          return (
            <div
              key={row.label}
              className="flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${row.tone}`}
                >
                  <Icon className="w-3 h-3" />
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#f3f7f4] truncate leading-tight">
                    {row.label}
                  </div>
                  <div className="text-[9px] text-[#8ea396] leading-tight">
                    {row.time}
                  </div>
                </div>
              </div>
              <span
                className={`num font-bold shrink-0 ${
                  row.positive ? 'text-[#3EB37A]' : 'text-[#c0b0ff]'
                }`}
              >
                {row.amount}
              </span>
            </div>
          );
        })}
      </div>
    </div>

    {/* Compact USDC mini card echoing Photo 2 */}
    <div className="absolute left-1 bottom-2 z-20 rounded-[16px] bg-[#121922] border border-[#c0b0ff]/25 px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.6)] -rotate-[3deg]">
      <div className="text-[9px] text-[#c0b0ff]">USDC Balance</div>
      <div className="num text-[12px] font-bold text-[#f3f7f4]">$220.00</div>
    </div>
  </div>
);

const SlideThreeVisual: React.FC = () => (
  <div className="relative w-full max-w-[330px] h-[252px] mx-auto select-none">
    {/* Back Ajo Score card styled after Photo 1's level readout */}
    <div className="absolute left-1 top-2 w-[215px] rounded-[22px] bg-[#0f1913] border border-white/[0.08] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.6)] -rotate-[4deg]">
      <div className="flex items-center gap-2.5">
        <span className="w-[3px] h-9 rounded-full bg-[#3EB37A]" />
        <div>
          <div className="num text-[24px] font-extrabold leading-none text-[#f3f7f4]">
            840
          </div>
          <div className="text-[10px] text-[#8ea396] mt-0.5">Ajo Score</div>
        </div>
        <div className="ml-auto text-right">
          <div className="text-[9px] text-[#8ea396]">Tier</div>
          <div className="w-6 h-6 rounded-full bg-[#c0b0ff] text-[#0a120d] text-[11px] font-extrabold flex items-center justify-center">
            2
          </div>
        </div>
      </div>
    </div>

    {/* Dark glassy geometric card echoing Photo 1's folded accent card in AJO emerald/lilac */}
    <div className="relative z-10 ml-auto mt-16 w-[262px] h-[156px] rounded-[24px] bg-gradient-to-br from-[#1b2922]/90 via-[#121c17]/92 to-[#0e1612]/95 backdrop-blur-md border border-white/[0.13] p-4 shadow-[0_24px_56px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-hidden rotate-[2deg]">
      {/* Geometric folded emerald/lilac ribbon inspired by Photo 1 */}
      <svg
        aria-hidden="true"
        viewBox="0 0 262 156"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id="ajoFold1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3EB37A" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#115734" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="ajoFold2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c0b0ff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#796EE6" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <polygon points="150,156 262,60 262,156" fill="url(#ajoFold1)" />
        <polygon points="175,156 262,92 262,156" fill="url(#ajoFold2)" />
        <polygon points="118,156 205,78 232,156" fill="#090f0c" opacity="0.72" />
      </svg>

      <div className="relative z-10 h-full flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AjoLogo size={26} />
            <span className="text-[11px] font-bold text-[#f3f7f4] tracking-wide">
              AJO ComFi
            </span>
          </div>
          <span className="text-[9px] font-semibold text-[#8ea396] uppercase tracking-wider">
            Verified
          </span>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] text-[#8ea396]">Escrow protected</div>
          <div className="text-[15px] font-bold text-[#f3f7f4] tracking-tight">
            Every payout safe
          </div>
        </div>
      </div>
    </div>

    {/* Compact security badge pill from Photo 2 */}
    <div className="absolute left-2 bottom-2 z-20 rounded-full bg-[#111c15] border border-[#3EB37A]/30 px-3 py-1.5 shadow-[0_14px_30px_rgba(0,0,0,0.6)] flex items-center gap-1.5">
      <ShieldCheck className="w-3.5 h-3.5 text-[#3EB37A]" />
      <span className="text-[10px] font-semibold text-[#f3f7f4]">
        BVN &amp; NIN verified
      </span>
      <CheckCircle2 className="w-3 h-3 text-[#c0b0ff]" />
    </div>
  </div>
);

const SLIDES = [
  {
    key: 'circles',
    eyebrow: 'Trusted Circles',
    title: 'Save together, grow comfortably',
    description:
      'Create or join verified Ajo contribution groups with friends, family, and trusted peers.',
    visual: <SlideOneVisual />,
  },
  {
    key: 'payouts',
    eyebrow: 'Zero Stress',
    title: 'Automated turns & instant payouts',
    description:
      'No more chasing reminders. Contributions are tracked automatically and disbursed on schedule.',
    visual: <SlideTwoVisual />,
  },
  {
    key: 'security',
    eyebrow: 'Protected Funds',
    title: 'Every member verified, every payout safe',
    description:
      'Backed by KYC identity checks, Ajo trust scores, and bank-grade escrow protection.',
    visual: <SlideThreeVisual />,
  },
] as const;

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  onStartSignUp,
  onLogin,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const startXRef = useRef(0);
  const totalSlides = SLIDES.length;
  const isLastSlide = currentIndex === totalSlides - 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => Math.min(totalSlides - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalSlides]);

  const handlePrimary = () => {
    if (isLastSlide) {
      onStartSignUp();
    } else {
      setCurrentIndex((i) => Math.min(totalSlides - 1, i + 1));
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    startXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const diff = startXRef.current - e.changedTouches[0].clientX;
    if (diff > 40 && currentIndex < totalSlides - 1) {
      setCurrentIndex((i) => i + 1);
    } else if (diff < -40 && currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#121915] text-[#f3f7f4] flex items-center justify-center sm:p-6">
      <main className="relative w-full max-w-[420px] min-h-[100dvh] sm:min-h-[760px] sm:max-h-[820px] sm:rounded-[34px] flex flex-col justify-between p-6 overflow-hidden border border-white/[0.1] shadow-[0_28px_72px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.08)] bg-[#161f1a]">
        {/* Restrained ambient lighting echoing AJO emerald & lilac */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[300px] rounded-full bg-[radial-gradient(circle,rgba(31,122,76,0.24)_0%,rgba(192,176,255,0.08)_46%,transparent_72%)]"
        />

        {/* Top Header */}
        <header className="relative z-10 flex items-center justify-between pt-1">
          <div className="flex items-center gap-2.5">
            <AjoLogo size={34} />
            <div className="leading-tight">
              <div className="font-display text-[16px] font-extrabold tracking-tight text-[#f3f7f4]">
                AJO <span className="text-[#3EB37A]">ComFi</span>
              </div>
              <div className="text-[10px] text-[#8ea396] tracking-wide">
                Trust · Discipline · Transparency · <span className="num text-[#c0b0ff]/80">V1.0-beta</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCurrentIndex(totalSlides - 1)}
            className={`px-2.5 py-1.5 text-xs font-semibold text-[#8ea396] hover:text-[#f3f7f4] transition-colors ${
              isLastSlide ? 'invisible' : 'visible'
            }`}
          >
            Skip
          </button>
        </header>

        {/* Slides Viewport */}
        <section
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative z-10 flex-1 w-full flex flex-col justify-center overflow-hidden my-3"
          aria-live="polite"
        >
          <div
            className={`flex w-full shrink-0 transition-transform duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              currentIndex === 0
                ? 'translate-x-0'
                : currentIndex === 1
                  ? '-translate-x-full'
                  : '-translate-x-[200%]'
            }`}
          >
            {SLIDES.map((slide) => (
              <div
                key={slide.key}
                className="w-full shrink-0 px-1 py-2 flex flex-col items-center text-center overflow-hidden"
              >
                <div className="w-full mb-5 px-2">{slide.visual}</div>

                <div className="inline-flex items-center gap-2 mb-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#c0b0ff]">
                  <span className="w-4 h-[1.5px] rounded-full bg-[#3EB37A]" />
                  <span>{slide.eyebrow}</span>
                  <span className="w-4 h-[1.5px] rounded-full bg-[#c0b0ff]/60" />
                </div>

                <h1 className="font-display text-[24px] font-extrabold text-[#f3f7f4] leading-[1.2] tracking-[-0.02em] max-w-[320px]">
                  {slide.title}
                </h1>
                <p className="text-[14px] text-[#8ea396] leading-[1.55] mt-2.5 max-w-[310px]">
                  {slide.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Controls */}
        <div className="relative z-10 pt-2">
          {/* Tactile pagination dots */}
          <div
            className="flex justify-center gap-2 mb-5"
            role="tablist"
            aria-label="Onboarding steps"
          >
            {SLIDES.map((slide, index) => {
              const active = index === currentIndex;
              return (
                <button
                  key={slide.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Slide ${index + 1}: ${slide.eyebrow}`}
                  onClick={() => setCurrentIndex(index)}
                  className={`h-[6px] rounded-full transition-all duration-300 ${
                    active
                      ? 'w-7 bg-gradient-to-r from-[#3EB37A] to-[#c0b0ff]'
                      : 'w-2 bg-[#1c2a22] hover:bg-[#2a3f33]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 pb-1">
            <button
              type="button"
              onClick={handlePrimary}
              className="w-full min-h-[50px] rounded-[14px] text-[15px] font-bold text-white bg-gradient-to-r from-[#1f7a4c] to-[#2ea268] border border-[#3EB37A]/35 shadow-[0_10px_28px_rgba(31,122,76,0.32)] hover:brightness-110 active:scale-[0.985] transition-all"
            >
              {isLastSlide ? 'Start Your Ajo' : 'Next'}
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="w-full min-h-[50px] rounded-[14px] text-[14px] font-semibold text-[#f3f7f4] bg-[#0f1913] border border-white/[0.08] hover:bg-[#142119] active:scale-[0.985] transition-all"
            >
              Log In to My Circle
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
