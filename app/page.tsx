import { redirect } from "next/navigation";

// A página inicial é o "Hoje"; sem sessão, o proxy já manda para /login.
export default function Home() {
  redirect("/hoje");
}
