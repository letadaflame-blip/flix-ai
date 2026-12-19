"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type AuthMode = "signin" | "signup" | "forgot" | "new-password";

const config: Record<AuthMode, { title: string; description: string; submit: string }> = {
  signin: { title: "Welcome back", description: "Sign in to pick up where you left off.", submit: "Sign in" },
  signup: { title: "Create your account", description: "Start building thoughtful GitHub automation.", submit: "Create account" },
  forgot: { title: "Reset your password", description: "We'll email you a secure password reset link.", submit: "Send reset link" },
  "new-password": { title: "Choose a new password", description: "Use a strong password you don't use elsewhere.", submit: "Update password" },
};

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = window.location.origin;
      if (mode === "signup") {
        const { error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
            data: { full_name: name.trim() },
          },
        });
        if (authError) throw authError;
        setNotice("Check your email to verify your account before signing in.");
      } else if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        router.push("/dashboard");
      } else if (mode === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${origin}/auth/callback?next=/reset-password/new`,
        });
        if (authError) throw authError;
        setNotice("If an account exists for that address, a reset link is on its way.");
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setNotice("Your password has been updated. You can now sign in.");
        router.replace("/signin");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const { title, description, submit: submitLabel } = config[mode];
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <Link className="brand" href="/"><span className="brand-mark">F</span><span>FLIX<span className="brand-ai">AI</span></span></Link>
        <h1>{title}</h1>
        <p>{description}</p>
        <form onSubmit={submit}>
          {mode === "signup" && <div className="field"><label htmlFor="name">Name</label><input id="name" autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" required /></div>}
          {mode !== "new-password" && <div className="field"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></div>}
          {(mode === "signin" || mode === "signup" || mode === "new-password") && <div className="field"><label htmlFor="password">{mode === "new-password" ? "New password" : "Password"}</label><input id="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === "signin" ? "Your password" : "At least 10 characters"} required /></div>}
          {mode === "signin" && <div style={{ textAlign: "right", marginTop: -7 }}><Link href="/forgot-password" className="text-link">Forgot password?</Link></div>}
          {error && <div role="alert" className="form-error">{error}</div>}
          {notice && <div role="status" className="form-success">{notice}</div>}
          <button className="button button-primary auth-submit" disabled={busy}>{busy ? "Please wait…" : submitLabel}<span aria-hidden="true">→</span></button>
        </form>
        <div className="auth-foot">
          {mode === "signin" && <>New to FLIX AI? <Link href="/signup">Create an account</Link></>}
          {mode === "signup" && <>Already have an account? <Link href="/signin">Sign in</Link></>}
          {mode === "forgot" && <>Remembered it? <Link href="/signin">Back to sign in</Link></>}
          {mode === "new-password" && <>Need a fresh link? <Link href="/forgot-password">Reset again</Link></>}
        </div>
        <Link href="/" className="auth-back">← Back to FLIX AI</Link>
      </section>
    </main>
  );
}
