import { AuthFrame } from "@/components/auth/auth-frame";

export default function AuthLayout({ children }: LayoutProps<"/auth">) {
  return <AuthFrame>{children}</AuthFrame>;
}
