import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Anchor, ArrowRight, Mail, Sparkles } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useStudy } from "@/lib/study-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function AuthGate({ onAuthenticated }: { onAuthenticated?: () => void }) {
  const { enterDemoMode } = useStudy();
  const navigate = useNavigate();
  const [pendingProvider, setPendingProvider] = useState<"google" | "lovable" | null>(null);
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [confirmNotice, setConfirmNotice] = useState<string | null>(null);

  async function handleOAuth(provider: "google" | "lovable") {
    setPendingProvider(provider);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error("Sign-in could not be completed. Please try again.");
        return;
      }
      if (result.redirected) return;
      if (onAuthenticated) {
        onAuthenticated();
      } else {
        await navigate({ to: "/dashboard" });
      }
    } finally {
      setPendingProvider(null);
    }
  }

  function handleDemo() {
    enterDemoMode();
    if (onAuthenticated) {
      onAuthenticated();
    } else {
      void navigate({ to: "/dashboard" });
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      toast.error("Enter a valid email and a password of at least 6 characters.");
      return;
    }
    setEmailLoading(true);
    setConfirmNotice(null);
    try {
      if (authTab === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) {
          toast.error(error.message);
          return;
        }
        if (onAuthenticated) onAuthenticated();
        else await navigate({ to: "/dashboard" });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        if (data.session) {
          if (onAuthenticated) onAuthenticated();
          else await navigate({ to: "/dashboard" });
        } else {
          setConfirmNotice(`Confirmation link sent to ${cleanEmail}. Check your inbox to activate your account.`);
          setPassword("");
        }
      }
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleForgotPassword() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error("Enter your email address first so we can send a reset link.");
      return;
    }
    setEmailLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(`Password reset email sent to ${cleanEmail}.`);
    } finally {
      setEmailLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between px-4 py-8 sm:px-8">
      <header className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Anchor className="size-4" />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight">AnchorStudy</span>
        </div>
        <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Distraction-free study desk
        </span>
      </header>

      <main className="mx-auto my-10 grid w-full max-w-5xl items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="space-y-6">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">
            Student accountability workspace
          </p>
          <h1 className="font-display text-5xl leading-[1.06] font-medium tracking-tight text-foreground sm:text-6xl">
            One calm desk for every exam, draft, and deadline.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Stop juggling disconnected tabs. Click any course or exam topic to open your syllabus
            checklists, linked files, Markdown notes, and focus timer side by side.
          </p>
          <div className="grid gap-3 pt-2 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm font-medium text-foreground">Urgency Dashboard</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Deadlines ranked by time left, daily checklist, and one-click week rescue.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm font-medium text-foreground">Unified Split-Screen</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Collapsible exam topics and files beside Markdown notes and a pinned Pomodoro bar.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm font-medium text-foreground">Assignment Pre-Flight</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Upload your draft and grading rubric to verify every criterion before submitting.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <h2 className="font-display text-2xl font-medium text-foreground">Enter your workspace</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Sign in to sync your courses, notes, and uploaded rubrics across devices.
          </p>

          <div className="mt-5 grid grid-cols-2 rounded-lg bg-muted p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={authTab === "signin"}
              onClick={() => {
                setAuthTab("signin");
                setConfirmNotice(null);
              }}
              className={cn(
                "rounded-md py-1.5 text-xs font-medium transition-colors",
                authTab === "signin" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === "signup"}
              onClick={() => {
                setAuthTab("signup");
                setConfirmNotice(null);
              }}
              className={cn(
                "rounded-md py-1.5 text-xs font-medium transition-colors",
                authTab === "signup" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label htmlFor="auth-email" className="text-xs">Email</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                required
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-password" className="text-xs">Password</Label>
                {authTab === "signin" && (
                  <button
                    type="button"
                    onClick={() => void handleForgotPassword()}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <Input
                id="auth-password"
                type="password"
                autoComplete={authTab === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                minLength={6}
                required
              />
            </div>

            {confirmNotice && (
              <p className="rounded-lg bg-success-soft px-3 py-2 text-xs text-success">
                {confirmNotice}
              </p>
            )}

            <Button type="submit" variant="secondary" disabled={emailLoading || pendingProvider !== null} className="h-10 w-full gap-2 text-sm font-medium">
              <Mail className="size-4" />
              {emailLoading
                ? "Please wait..."
                : authTab === "signin"
                  ? "Sign in with Email"
                  : "Sign up with Email"}
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or continue with</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={pendingProvider !== null || emailLoading}
              onClick={() => handleOAuth("google")}
              className="h-11 w-full justify-center gap-2.5 rounded-lg border border-google-border bg-google-bg px-3 text-[14px] leading-5 font-medium text-google-text hover:bg-muted/60"
              style={{ fontFamily: "var(--font-google)" }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="size-[18px] shrink-0" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              {pendingProvider === "google" ? "Connecting to Google..." : "Continue with Google"}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={pendingProvider !== null || emailLoading}
              onClick={() => handleOAuth("lovable")}
              className="h-11 w-full justify-center gap-2.5 rounded-lg text-[14px] leading-5 font-medium"
            >
              <LovableMark className="size-[18px]" />
              {pendingProvider === "lovable" ? "Connecting to Lovable..." : "Continue with Lovable"}
            </Button>
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or explore first</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button
            type="button"
            onClick={handleDemo}
            className="h-11 w-full justify-between rounded-lg px-4 text-sm font-medium"
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="size-4" />
              Try Demo Mode
            </span>
            <ArrowRight className="size-4" />
          </Button>
          <p className="mt-2.5 text-center text-xs text-muted-foreground">
            Pre-loaded with 3 sample courses, deadlines, notes, and a rubric pre-flight check. No sign-up required.
          </p>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl text-xs text-muted-foreground">
        Built for deep focus · Calm accountability without noisy feeds
      </footer>
    </div>
  );
}