import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar · Gestão App" };

export default function LoginPage() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-[#f0f1ed] px-4 py-10">
      <Card
        variant="elevated"
        className="w-full max-w-sm gap-6 rounded-[30px] border border-black/5 bg-[#fafbf8] py-8 shadow-sm"
      >
        <CardHeader className="px-7">
          <h1 className="text-2xl font-semibold tracking-tight text-[#191c18]">
            Gestão App
          </h1>
          <CardDescription className="text-xs text-[#777b74]">
            Entre para ver seus projetos e tarefas.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-7">
          <Suspense>
            <LoginForm />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
