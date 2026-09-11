import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/treasury")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/access" });
  },
});
