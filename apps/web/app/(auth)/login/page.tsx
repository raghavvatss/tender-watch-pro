"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, FileSearch, Lock, Mail } from "lucide-react";
import toast from "react-hot-toast";
import { authAPI } from "@/lib/api";
import { useAuthStore } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();

  const [email, setEmail] = useState("Raghavvats84@gmail.com");
  const [password, setPassword] = useState("Raghav");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!email.trim()) {
      toast.error("Please enter email");
      return;
    }

    if (!password.trim()) {
      toast.error("Please enter password");
      return;
    }

    try {
      setIsLoading(true);

      const response = await authAPI.login(email.trim(), password);
      const { access_token, user } = response.data;

      setAuth(user, access_token);

      toast.success("Login successful");
      router.push("/");
    } catch (error: any) {
      const message =
        error?.response?.data?.detail || "Invalid email or password";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#111827]">
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[1fr_0.9fr]">
        <section className="hidden border-r border-[#dedbd2] bg-[#f1eee6] p-10 lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <FileSearch className="h-5 w-5" />
              </div>

              <div>
                <p className="text-lg font-extrabold">Tender Watch Pro</p>
                <p className="text-sm text-[#6b7280]">AI Tender Workspace</p>
              </div>
            </div>

            <div className="mt-20 max-w-xl">
              <p className="mb-4 inline-flex rounded-full border border-[#d5d1c7] bg-white px-4 py-2 text-sm font-bold text-blue-700">
                Government tender intelligence
              </p>

              <h1 className="text-5xl font-black leading-tight tracking-tight">
                Track tenders, shortlist opportunities, and manage bids in one place.
              </h1>

              <p className="mt-5 text-lg leading-8 text-[#4b5563]">
                A clean workspace for discovering relevant tenders, monitoring deadlines,
                tracking applications, and turning tender data into action.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <AuthStat label="Tenders" value="1,284+" />
            <AuthStat label="AI Match" value="92%" />
            <AuthStat label="Alerts" value="Live" />
          </div>
        </section>

        <section className="flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-md">
            <div className="mb-8 text-center lg:hidden">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <FileSearch className="h-5 w-5" />
              </div>
              <p className="text-xl font-extrabold">Tender Watch Pro</p>
            </div>

            <div className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-8 shadow-sm">
              <div>
                <h2 className="text-3xl font-black tracking-tight">Welcome back</h2>
                <p className="mt-2 text-sm text-[#6b7280]">
                  Login to continue to your tender dashboard.
                </p>
              </div>

              <form onSubmit={handleLogin} className="mt-8 space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-bold text-[#374151]">
                    Email
                  </label>

                  <div className="flex h-12 items-center gap-3 rounded-2xl border border-[#d5d1c7] bg-white px-4">
                    <Mail className="h-4 w-4 text-[#6b7280]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-[#374151]">
                    Password
                  </label>

                  <div className="flex h-12 items-center gap-3 rounded-2xl border border-[#d5d1c7] bg-white px-4">
                    <Lock className="h-4 w-4 text-[#6b7280]" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter password"
                      className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="text-[#6b7280] hover:text-[#111827]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="h-12 w-full rounded-2xl bg-[#111827] px-5 text-sm font-extrabold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoading ? "Logging in..." : "Login"}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-[#6b7280]">
                New user?{" "}
                <Link href="/signup" className="font-extrabold text-blue-700">
                  Create account
                </Link>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function AuthStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-white p-5">
      <p className="text-2xl font-black text-[#111827]">{value}</p>
      <p className="mt-1 text-sm font-medium text-[#6b7280]">{label}</p>
    </div>
  );
}