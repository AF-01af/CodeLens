import { sessionUserId } from "@project/auth";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";

import { LensArtwork } from "@/components/LensArtwork";

export const metadata = { title: "Log in or create a student account", description: "Join your CodeLens classroom to submit code, review a classmate’s work and receive line-by-line feedback." };

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string }> }) {
  const { next, mode } = await searchParams;
  const destination = typeof next === "string" && /^\/submissions\/[\w-]+\/review$/.test(next) ? next : "/";
  if (await sessionUserId()) redirect(destination);
  return (
    <main className="login-shell">
      <section className="login-intro">
        <a href="/" className="brand"><span aria-hidden="true">⌘</span> CodeLens</a>
        <h1>A closer look at code.</h1>
        <p className="login-summary">Submit coursework, review a classmate’s code and discuss the lines that matter.</p>
        <LensArtwork/>
      </section>
      <section className="login-form">

        <AuthForm destination={destination} initialRegister={mode === "register"} />
        {process.env.NODE_ENV === "development" && (
          <details className="demo-login"><summary>Testing the demo?</summary><p>Use <strong>prof</strong>, <strong>student-a</strong>, <strong>student-b</strong>. Password for all three: <strong>123</strong>. Run the demo seed first.</p></details>
        )}
      </section>
    </main>
  );
}
