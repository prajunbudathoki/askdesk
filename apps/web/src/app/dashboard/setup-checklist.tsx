import { CircleIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const STEPS = [
  "Upload a Document",
  "Set up and install the widget",
  "Add an Allowed domain",
] as const;

export function SetupChecklist() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Set up Ask Desk</CardTitle>
        <CardDescription>
          The Assistant answers from your Documents once the widget is live.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col divide-y">
          {STEPS.map((step) => (
            <li
              key={step}
              className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              <CircleIcon
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
              <span className="flex-1 text-sm">{step}</span>
              <Badge variant="outline" className="text-muted-foreground">
                Coming soon
              </Badge>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
