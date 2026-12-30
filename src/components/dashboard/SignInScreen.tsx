import React from 'react';
import { ArrowRight, Lock, Search, Sparkles } from 'lucide-react';
import { SAMPLE_ASSETS } from '../../lib/sampleData.ts';
import { LogoMark } from './LogoMark.tsx';
import { SafeImage } from '../ui/SafeImage.tsx';

interface SignInScreenProps {
  onSignIn: () => void;
  onExploreDemo: () => void;
  signingIn: boolean;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  onSignIn,
  onExploreDemo,
  signingIn,
}) => (
  <div className="min-h-screen bg-background text-foreground flex flex-col">
    <header className="h-16 px-6 sm:px-10 flex items-center justify-between gap-8 border-b border-border">
      <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <LogoMark />
        <span className="font-display text-lg font-semibold tracking-tight">Lumina Photos</span>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onSignIn}
          disabled={signingIn}
          className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap disabled:opacity-60"
        >
          {signingIn ? 'Signing in...' : 'Sign in'}
        </button>
      </div>
    </header>

    <main className="flex-1 max-w-6xl w-full mx-auto px-6 sm:px-10 py-12 lg:py-20 grid lg:grid-cols-12 gap-12 items-stretch">
      <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
        <p className="text-xs font-medium text-primary tracking-wide">
          Private cloud photo library
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-balance">
          Every moment, effortlessly found.
        </h1>
        <p className="text-[15px] text-muted leading-relaxed max-w-md">
          Organize your library by day, month, and year. Search naturally for scenes and subjects with Gemini AI, curate shared albums, and revisit memories from years past.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onExploreDemo}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-border text-foreground text-sm font-medium hover:bg-surface-hover transition-colors whitespace-nowrap"
          >
            Explore sample library
          </button>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-6 border-t border-border text-xs text-muted">
          <div className="space-y-1">
            <Search className="h-4 w-4 text-primary" />
            <p className="font-medium text-foreground">Semantic search</p>
            <p>Find photos by what is inside them.</p>
          </div>
          <div className="space-y-1">
            <Sparkles className="h-4 w-4 text-primary" />
            <p className="font-medium text-foreground">Smart memories</p>
            <p>Rediscover moments from prior years.</p>
          </div>
          <div className="space-y-1">
            <Lock className="h-4 w-4 text-primary" />
            <p className="font-medium text-foreground">Private by default</p>
            <p>Owner-scoped access and revocable links.</p>
          </div>
        </div>
      </div>

      {/* Right bento showcase using generated photography */}
      <div className="lg:col-span-7 grid grid-cols-6 grid-rows-6 gap-3 min-h-[380px] lg:min-h-[460px]">
        <div className="col-span-4 row-span-4 rounded-2xl overflow-hidden bg-surface">
          <SafeImage
            src={SAMPLE_ASSETS.alpineLake}
            alt="Alpine lake mountain reflection at sunrise"
            loading="eager"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="col-span-2 row-span-3 rounded-2xl overflow-hidden bg-surface">
          <SafeImage
            src={SAMPLE_ASSETS.tokyoLanterns}
            alt="Lantern-lit Kyoto alley at twilight"
            loading="eager"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="col-span-2 row-span-3 rounded-2xl overflow-hidden bg-surface">
          <SafeImage
            src={SAMPLE_ASSETS.goldenRetriever}
            alt="Golden retriever dog in sunlit meadow"
            loading="eager"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="col-span-2 row-span-2 rounded-2xl overflow-hidden bg-surface">
          <SafeImage
            src={SAMPLE_ASSETS.coastalSunset}
            alt="Pacific coastline golden hour sunset"
            loading="eager"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="col-span-2 row-span-2 rounded-2xl overflow-hidden bg-surface">
          <SafeImage
            src={SAMPLE_ASSETS.artisanCoffee}
            alt="Latte art and croissant on sunny cafe table"
            loading="eager"
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    </main>
  </div>
);
