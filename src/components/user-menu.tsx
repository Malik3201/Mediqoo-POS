"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, User as UserIcon } from "lucide-react";
import { useSession, signOut as nextAuthSignOut } from "next-auth/react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserMenu() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: session } = useSession();

  const profile = {
    name: session?.user?.name || "Admin",
    email: session?.user?.email || "",
    role: (session?.user as any)?.roleName || (session?.user as any)?.role || "admin",
  };

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await nextAuthSignOut({ redirect: false });
    router.push("/auth");
  };

  const initials = profile.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 gap-2 rounded-full border border-border/80 bg-card pl-1 pr-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-orange-200 hover:bg-orange-50/70 dark:hover:bg-orange-950/30"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-[#0C0E12] text-white ring-2 ring-[#EA580C]/45 text-[11px] font-bold">
            {initials}
          </span>
          <span className="hidden sm:inline max-w-[130px] truncate text-xs font-semibold text-foreground">
            {profile.name}
          </span>
          <ChevronDown className="hidden sm:inline h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl border-border/90 shadow-lg">
        <DropdownMenuLabel className="flex flex-col gap-0.5 py-2.5">
          <span className="text-sm font-bold text-foreground">{profile.name}</span>
          <span className="truncate text-xs text-muted-foreground font-normal">
            {profile.email}
          </span>
          <span className="mt-1.5 inline-flex w-fit items-center rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
            {profile.role}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled className="rounded-lg">
          <UserIcon className="mr-2 h-4 w-4" /> Profile
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="rounded-lg text-red-600 focus:bg-red-50 focus:text-red-700"
          onSelect={(e) => {
            e.preventDefault();
            void signOut();
          }}
        >
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
