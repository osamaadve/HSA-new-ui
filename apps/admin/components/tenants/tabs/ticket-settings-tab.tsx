"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tenant } from "@/lib/types/tenant"

interface TicketSettingsTabProps {
  tenant: Tenant
}

export function TicketSettingsTab({ tenant }: TicketSettingsTabProps) {
  return (
    <div className="space-y-4">
      <Tabs defaultValue="priorities" className="space-y-4">
        <TabsList>
          <TabsTrigger value="priorities">Priorities & SLA</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
        </TabsList>

        <TabsContent value="priorities">
          <Card>
            <CardHeader>
              <CardTitle>Ticket Priorities</CardTitle>
              <CardDescription>
                Define priority levels and their SLA response times.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-[300px] items-center justify-center text-muted-foreground">
                Ticket priorities management coming soon...
                <br />
                <span className="text-xs">Backend functions required - see required_backend_changes.md</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <Card>
            <CardHeader>
              <CardTitle>Ticket Categories</CardTitle>
              <CardDescription>
                Organize tickets into hierarchical categories.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-[300px] items-center justify-center text-muted-foreground">
                Ticket categories management coming soon...
                <br />
                <span className="text-xs">Backend functions required - see required_backend_changes.md</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
