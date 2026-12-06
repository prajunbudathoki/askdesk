import Link from "next/link";
import { AuthHeading, authButtonClass } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";

/** For check-your-email screens opened without a valid `?email=`. */
export function MissingEmail({ href }: { href: string }) {
  return (
    <FieldGroup>
      <AuthHeading title="Something's missing.">
        We couldn&apos;t tell which email to check. Start again.
      </AuthHeading>
      <Button
        variant="liquid"
        nativeButton={false}
        render={<Link href={href} />}
        className={authButtonClass}
      >
        Start again
      </Button>
    </FieldGroup>
  );
}
