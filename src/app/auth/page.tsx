"use client";

import { useState, useEffect } from "react";
import { getSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandLogo } from "@/components/landing/BrandLogo";

export default function AuthPage() {
  const router = useRouter();

  const [callbackUrl, setCallbackUrl] = useState("/dashboard");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const from = urlParams.get("from");
      if (from) {
        setCallbackUrl(from);
      }
    }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        redirect: false,
        email: email.trim(),
        password,
        callbackUrl,
      });
      if (res?.error) {
        throw new Error(res.error);
      }
      const sess: any = await getSession();
      if (sess?.user?.role === "sales_agent") {
        router.push("/agent");
      } else if (res?.url) {
        router.push(res.url);
      } else {
        router.push("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="aivra-grid-bg relative min-h-screen flex flex-col items-center justify-center bg-[#FAF8F6] px-4 py-12">
      <div
        className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full opacity-[0.1] blur-3xl"
        style={{ background: "radial-gradient(circle, #EA580C 0%, transparent 70%)" }}
      />

      <div className="relative w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors hover:text-[#EA580C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to AivraSolPOS
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C]">
            <ShieldCheck className="h-3 w-3" />
            Admin Access
          </span>
        </div>

        <Card className="w-full rounded-3xl border border-stone-200/90 bg-white shadow-[0_24px_60px_-24px_rgba(15,23,42,0.16)]">
          <CardHeader className="text-center space-y-3 pb-4 pt-8">
            <div className="flex justify-center">
              <BrandLogo href="/" variant="light" size="md" />
            </div>
            <div>
              <CardTitle className="font-display text-2xl font-extrabold tracking-tight text-slate-950">
                Administrator Sign In
              </CardTitle>
              <CardDescription className="mt-1 text-slate-500">
                Sign in to manage licenses, releases &amp; pharmacies
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="px-7 pb-8">
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 rounded-xl border-stone-200 focus-visible:ring-[#EA580C]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-semibold text-slate-700">
                  Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 rounded-xl border-stone-200 focus-visible:ring-[#EA580C]"
                />
              </div>
              {error && (
                <p
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                  role="alert"
                >
                  {error}
                </p>
              )}
              <Button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl bg-[#EA580C] font-semibold text-white shadow-[0_4px_14px_rgba(234,88,12,0.28)] hover:bg-[#C2410C]"
              >
                {loading ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
