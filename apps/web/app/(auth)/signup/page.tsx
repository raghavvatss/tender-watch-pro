"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Eye,
  EyeOff,
  FileSearch,
  Lock,
  Mail,
  Phone,
  User,
} from "lucide-react";
import toast from "react-hot-toast";
import { authAPI } from "@/lib/api";
import { useAuthStore } from "@/lib/auth";

export default function SignupPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();

  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!fullName.trim()) {
      toast.error("Please enter full name");
      return;
    }

    if (!email.trim()) {
      toast.error("Please enter email");
      return;
    }

    if (!password.trim() || password.length < 4) {
      toast.error("Password must be at least 4 characters");
      return;
    }

    try {
      setIsLoading(true);

      const response = await authAPI.signup({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        company_name: companyName.trim() || undefined,
        phone: phone.trim() || undefined,
      });

      const { access_token, user } = response.data;

      setAuth(user, access_token);

      toast.success("Account created successfully");
      router.push("/");
    } catch (error: any) {
      const message =
        error?.response?.data?.detail || "Could not create account";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#111827]">
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[0.9fr_1fr]">
        <section className="flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-lg">
            <div className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-8 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                  <FileSearch className="h-5 w-5" />
                </div>

                <div>
                  <p className="text-xl font-extrabold">Tender Watch Pro</p>
                  <p className="text-sm text-[#6b7280]">Create your workspace</p>
                </div>
              </div>

              <div className="mt-8">
                <h1 className="text-3xl font-black tracking-tight">
                  Create new user
                </h1>
                <p className="mt-2 text-sm text-[#6b7280]">
                  Add your company and start tracking tenders.
                </p>
              </div>

              <form onSubmit={handleSignup} className="mt-8 space-y-5">
                <InputBox
                  label="Full Name"
                  icon={User}
                  value={fullName}
                  onChange={setFullName}
                  placeholder="Example: Raghav Vats"
                />

                <InputBox
                  label="Company Name"
                  icon={Building2}
                  value={companyName}
                  onChange={setCompanyName}
                  placeholder="Example: CPWD"
                />

                <InputBox
                  label="Email"
                  icon={Mail}
                  value={email}
                  onChange={setEmail}
                  placeholder="you@example.com"
                  type="email"
                />

                <InputBox
                  label="Phone"
                  icon={Phone}
                  value={phone}
                  onChange={setPhone}
                  placeholder="Optional phone number"
                />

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
                      placeholder="Minimum 4 characters"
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
                  {isLoading ? "Creating account..." : "Create Account"}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-[#6b7280]">
                Already have an account?{" "}
                <Link href="/login" className="font-extrabold text-blue-700">
                  Login
                </Link>
              </p>
            </div>
          </div>
        </section>

        <section className="hidden border-l border-[#dedbd2] bg-[#f1eee6] p-10 lg:flex lg:flex-col lg:justify-center">
          <p className="mb-4 inline-flex w-fit rounded-full border border-[#d5d1c7] bg-white px-4 py-2 text-sm font-bold text-blue-700">
            Tender intelligence platform
          </p>

          <h2 className="text-5xl font-black leading-tight tracking-tight">
            Build your company’s tender command center.
          </h2>

          <p className="mt-5 max-w-xl text-lg leading-8 text-[#4b5563]">
            Discover opportunities, assign tenders, track deadlines, maintain documents,
            and convert tender data into a structured operating system.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-4">
            <Feature title="Tender discovery" />
            <Feature title="AI match scoring" />
            <Feature title="Application tracking" />
            <Feature title="ERP workflows" />
          </div>
        </section>
      </div>
    </main>
  );
}

function InputBox({
  label,
  icon: Icon,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  icon: React.ElementType;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-bold text-[#374151]">
        {label}
      </label>

      <div className="flex h-12 items-center gap-3 rounded-2xl border border-[#d5d1c7] bg-white px-4">
        <Icon className="h-4 w-4 text-[#6b7280]" />
        <input
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
        />
      </div>
    </div>
  );
}

function Feature({ title }: { title: string }) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-white p-5">
      <p className="font-extrabold text-[#111827]">{title}</p>
      <p className="mt-1 text-sm text-[#6b7280]">Included in workspace</p>
    </div>
  );
}