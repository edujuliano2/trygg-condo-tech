import Link from "next/link";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-10">
      <Link href="/" className="mb-6 text-lg font-semibold tracking-tight">
        Síndico Assistente IA
      </Link>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
