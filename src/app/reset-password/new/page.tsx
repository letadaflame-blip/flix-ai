import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function NewPasswordPage() {
  return <AuthForm mode="new-password" />;
}
