import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function ComingSoon({
  title,
  milestone,
  description,
}: {
  title: string;
  milestone: string;
  description: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <Badge className="border-orange-200 bg-orange-50 text-[#C2410C] hover:bg-orange-50">
          {milestone}
        </Badge>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Module Roadmap</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>{description}</p>
          <p className="mt-2">
            This module is planned for {milestone} on the AivraSolPOS Admin Server. Core
            authentication, database, telemetry, and licensing services are already live.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
