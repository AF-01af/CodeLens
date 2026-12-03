import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const cookieStore = await cookies();
  if (cookieStore.has("codelens-user-id")) redirect("/");
  return (
    <main className="login-shell">
      <section className="login-intro">
        <p className="brand"><span aria-hidden="true">&lt;/&gt;</span> CodeLens</p>
        <h1>Peer code review for your course.</h1>
      </section>
      <section className="login-form">
        <h2 className="text-2xl font-semibold tracking-tight">Course workspace</h2>
        <p className="mt-2 text-sm text-neutral-600">Log in to your course workspace or create a student account.</p>
        <AuthForm />
        {process.env.NODE_ENV === "development" && (
          <p className="mt-6 rounded bg-slate-100 p-3 text-xs text-slate-700">Local demo accounts: <strong>prof</strong>, <strong>student-a</strong>, <strong>student-b</strong>. Password for all three: <strong>123</strong>. Run the demo seed first.</p>
        )}
      </section>
    </main>
  );
}
