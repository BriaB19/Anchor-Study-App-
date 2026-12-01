import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Anchor, BookOpen, ClipboardCheck, GraduationCap, LayoutDashboard, LogIn, LogOut } from "lucide-react";
import { useStudy } from "@/lib/study-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: ReactNode }) {
  const { mode, user, data, exitDemoMode, signOut } = useStudy();
  const location = useLocation();
  const navigate = useNavigate();

  const defaultCourseId = data.courses[0]?.id ?? "none";
  const isDashboard = location.pathname === "/dashboard";
  const isCourses = location.pathname === "/courses";
  const isWorkspace = location.pathname.startsWith("/workspace");
  const isPreflight = location.pathname === "/preflight";

  async function handleSignOut() {
    await signOut();
    await navigate({ to: "/", replace: true });
  }

  function handleSwitchToSignIn() {
    exitDemoMode();
    void navigate({ to: "/", replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/dashboard" className="flex items-center gap-2 shrink-0">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Anchor className="size-4" />
              </span>
              <span className="font-display text-lg font-semibold tracking-tight">AnchorStudy</span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
              <Link
                to="/dashboard"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isDashboard
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <LayoutDashboard className="size-4" />
                Dashboard
              </Link>
              <Link
                to="/courses"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isCourses
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <GraduationCap className="size-4" />
                Courses
              </Link>
              <Link
                to="/workspace/$courseId"
                params={{ courseId: defaultCourseId }}
                search={{ topic: undefined }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isWorkspace
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <BookOpen className="size-4" />
                Study Workspace
              </Link>
              <Link
                to="/preflight"
                search={{ deadline: undefined }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isPreflight
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <ClipboardCheck className="size-4" />
                Pre-Flight
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode === "demo" ? (
              <>
                <span className="hidden rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground sm:inline-flex">
                  Demo Mode
                </span>
                <Button size="sm" variant="outline" onClick={handleSwitchToSignIn} className="gap-1.5">
                  <LogIn className="size-3.5" />
                  <span>Sign in</span>
                </Button>
              </>
            ) : (
              <>
                <span className="hidden max-w-[180px] truncate text-xs text-muted-foreground sm:inline">
                  {user?.email ?? "Signed in"}
                </span>
                <Button size="sm" variant="ghost" onClick={handleSignOut} className="gap-1.5 text-muted-foreground">
                  <LogOut className="size-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            )}
          </div>
        </div>

        <nav
          className="grid grid-cols-4 border-t border-border/70 bg-card/90 md:hidden"
          aria-label="Mobile navigation"
        >
          <Link
            to="/dashboard"
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium border-b-2 transition-colors",
              isDashboard ? "border-primary text-primary" : "border-transparent text-muted-foreground",
            )}
          >
            <LayoutDashboard className="size-3.5" />
            Dashboard
          </Link>
          <Link
            to="/courses"
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium border-b-2 transition-colors",
              isCourses ? "border-primary text-primary" : "border-transparent text-muted-foreground",
            )}
          >
            <GraduationCap className="size-3.5" />
            Courses
          </Link>
          <Link
            to="/workspace/$courseId"
            params={{ courseId: defaultCourseId }}
            search={{ topic: undefined }}
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium border-b-2 transition-colors",
              isWorkspace ? "border-primary text-primary" : "border-transparent text-muted-foreground",
            )}
          >
            <BookOpen className="size-3.5" />
            Workspace
          </Link>
          <Link
            to="/preflight"
            search={{ deadline: undefined }}
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium border-b-2 transition-colors",
              isPreflight ? "border-primary text-primary" : "border-transparent text-muted-foreground",
            )}
          >
            <ClipboardCheck className="size-3.5" />
            Pre-Flight
          </Link>
        </nav>
      </header>

      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}