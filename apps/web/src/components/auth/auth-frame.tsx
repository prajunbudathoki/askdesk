import { Logo } from "@/components/brand/logo";
import { HERO_VIDEO } from "@/components/landing/hero-video";
import { LogoMark } from "@/components/landing/icons";

/** Two-column frame shared by every auth screen and the Workspace step. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center md:justify-start">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">{children}</div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-black lg:block">
        <video
          className="absolute inset-0 size-full object-cover"
          src={HERO_VIDEO}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          tabIndex={-1}
          aria-hidden="true"
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <LogoMark className="size-16 text-white drop-shadow-lg" />
        </div>
      </div>
    </div>
  );
}
