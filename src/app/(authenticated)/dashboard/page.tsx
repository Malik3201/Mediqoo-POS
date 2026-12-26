import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import Client from "@/models/Client";
import Project from "@/models/Project";
import License from "@/models/License";
import AuditLog from "@/models/AuditLog";
import { getServerSession } from "next-auth";
import { AdminExecutiveDashboard } from "@/components/dashboard/AdminExecutiveDashboard";

export const metadata = {
  title: "Dashboard · AivraSolPOS Admin Server",
  description: "AivraSolPOS executive revenue, growth, and pharmacy server dashboard.",
};

export default async function DashboardPage() {
  const session = await getServerSession();

  await connectToDatabase();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const [users, clients, projects, licenses, events24h, eventsTotal] = await Promise.all([
    Profile.countDocuments(),
    Client.countDocuments(),
    Project.countDocuments(),
    License.countDocuments(),
    AuditLog.countDocuments({ created_at: { $gte: yesterday } }),
    AuditLog.countDocuments(),
  ]);

  const displayName = session?.user?.name || session?.user?.email?.split("@")[0] || "Admin";

  return (
    <AdminExecutiveDashboard
      displayName={displayName}
      counts={{ users, clients, projects, licenses, events24h, eventsTotal }}
    />
  );
}
