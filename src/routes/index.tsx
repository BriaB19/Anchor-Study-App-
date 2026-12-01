import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGate } from "@/components/AuthGate";
import { useStudy } from "@/lib/study-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AnchorStudy — Sign In or Try Demo Mode" },
      {
        name: "description",
        content: "Sign in to AnchorStudy or launch one-click Demo Mode pre-loaded with sample courses, exam topics, and study notes.",
      },
      { property: "og:title", content: "AnchorStudy — Sign In or Try Demo Mode" },
      {
        property: "og:description",
        content: "One calm desk for every exam, draft, and deadline. Launch Demo Mode with zero sign-up.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { mode } = useStudy();
  const navigate = useNavigate();

  useEffect(() => {
    if (mode === "auth" || mode === "demo") {
      void navigate({ to: "/dashboard", replace: true });
    }
  }, [mode, navigate]);

  if (mode === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Preparing your study desk...
      </div>
    );
  }

  return <AuthGate />;
}
