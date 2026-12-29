import Link from "next/link";

import { BrandMark } from "@/components/brand/brand-mark";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link
        href="/"
        className="mb-6 rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <BrandMark size="md" />
      </Link>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
