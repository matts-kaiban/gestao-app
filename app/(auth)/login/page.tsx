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
    <main className="flex min-h-full flex-1 items-center justify-center bg-surface px-4 py-10">
      <Card variant="elevated" className="w-full max-w-sm gap-6 py-6">
        <CardHeader className="px-6">
          <h1 className="text-headline-s text-on-surface">Gestão App</h1>
          <CardDescription>
            Entre para ver seus projetos e tarefas.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-6">
          <Suspense>
            <LoginForm />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
