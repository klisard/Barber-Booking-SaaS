import { createClientServer } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { 
  Calendar, 
  Users, 
  Scissors, 
  Clock, 
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Smartphone
} from "lucide-react"
import { format } from "date-fns"

export default async function DashboardPage() {
  const supabase = createClientServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  // Get user's tenant
  const { data: membership } = await supabase
    .from("memberships")
    .select("tenant_id, tenants(name)")
    .eq("user_id", user.id)
    .single()

  if (!membership) {
    return (
      <div className="text-center py-8 sm:py-12 px-4">
        <AlertCircle className="h-10 w-10 sm:h-12 sm:w-12 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl sm:text-2xl font-semibold mb-2">No Barbershop Found</h2>
        <p className="text-sm sm:text-base text-gray-600">Please contact support to set up your barbershop.</p>
      </div>
    )
  }

  const tenantId = membership.tenant_id

  // Get stats
  const [
    { count: totalBookings },
    { count: todayBookings },
    { count: upcomingBookings },
    { count: totalStaff },
    { count: totalServices },
  ] = await Promise.all([
    supabase
      .from("bookings")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "confirmed"),
    supabase
      .from("bookings")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "confirmed")
      .gte("start_at", new Date().toISOString().split("T")[0]),
    supabase
      .from("bookings")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "confirmed")
      .gte("start_at", new Date().toISOString()),
    supabase
      .from("staff")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("active", true),
    supabase
      .from("services")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("active", true),
  ])

  // Get today's bookings
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const { data: todayBookingsList } = await supabase
    .from("bookings")
    .select("*, staff(name), services(name), customers(full_name)")
    .eq("tenant_id", tenantId)
    .eq("status", "confirmed")
    .gte("start_at", today.toISOString())
    .lt("start_at", tomorrow.toISOString())
    .order("start_at", { ascending: true })
    .limit(5)

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-2">Dashboard</h1>
        <p className="text-sm sm:text-base text-gray-600">Welcome back to {(membership.tenants as any)?.name}</p>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<Calendar className="h-5 w-5" />}
          title="Today's Bookings"
          value={todayBookings || 0}
          description="Appointments scheduled"
          color="text-blue-600"
          bgColor="bg-blue-50"
        />
        <StatCard
          icon={<TrendingUp className="h-5 w-5" />}
          title="Upcoming"
          value={upcomingBookings || 0}
          description="Future bookings"
          color="text-green-600"
          bgColor="bg-green-50"
        />
        <StatCard
          icon={<Users className="h-5 w-5" />}
          title="Active Staff"
          value={totalStaff || 0}
          description="Barbers available"
          color="text-purple-600"
          bgColor="bg-purple-50"
        />
        <StatCard
          icon={<Scissors className="h-5 w-5" />}
          title="Services"
          value={totalServices || 0}
          description="Active services"
          color="text-orange-600"
          bgColor="bg-orange-50"
        />
      </div>

      {/* Today's Bookings */}
      <div className="grid gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader className="px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0">
              <div>
                <CardTitle className="text-lg sm:text-xl">Today's Schedule</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  {format(new Date(), "EEEE, MMMM d, yyyy")}
                </CardDescription>
              </div>
              <Link href="/dashboard/bookings">
                <Button variant="outline" size="sm" className="w-full sm:w-auto">
                  View All
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="px-4 sm:px-6">
            {todayBookingsList && todayBookingsList.length > 0 ? (
              <div className="space-y-3 sm:space-y-4">
                {todayBookingsList.map((booking: any) => (
                  <div
                    key={booking.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0 p-3 sm:p-4 rounded-lg border bg-gray-50 hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-primary/10 flex-shrink-0">
                        <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm sm:text-base">
                          {format(new Date(booking.start_at), "HH:mm")} -{" "}
                          {format(new Date(booking.end_at), "HH:mm")}
                        </p>
                        <p className="text-xs sm:text-sm text-gray-600 truncate">
                          {(booking.customers as any)?.full_name || "Unknown Customer"}
                        </p>
                      </div>
                    </div>
                    <div className="text-left sm:text-right sm:pl-0">
                      <p className="font-medium text-sm sm:text-base">{(booking.services as any)?.name}</p>
                      <p className="text-xs sm:text-sm text-gray-600">{(booking.staff as any)?.name}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 sm:py-8">
                <Calendar className="h-10 w-10 sm:h-12 sm:w-12 mx-auto text-gray-400 mb-4" />
                <p className="text-sm sm:text-base text-gray-600">No bookings scheduled for today</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader className="px-4 sm:px-6">
            <CardTitle className="text-lg sm:text-xl">Quick Actions</CardTitle>
            <CardDescription className="text-xs sm:text-sm">Manage your barbershop</CardDescription>
          </CardHeader>
          <CardContent className="px-4 sm:px-6 space-y-2">
            <Link href="/dashboard/services" className="block">
              <Button variant="outline" className="w-full justify-start">
                <Scissors className="h-4 w-4 mr-2" />
                Manage Services
              </Button>
            </Link>
            <Link href="/dashboard/staff" className="block">
              <Button variant="outline" className="w-full justify-start">
                <Users className="h-4 w-4 mr-2" />
                Manage Staff
              </Button>
            </Link>
            <Link href="/dashboard/hours" className="block">
              <Button variant="outline" className="w-full justify-start">
                <Clock className="h-4 w-4 mr-2" />
                Working Hours
              </Button>
            </Link>
            <Link href="/dashboard/bookings" className="block">
              <Button variant="outline" className="w-full justify-start">
                <Calendar className="h-4 w-4 mr-2" />
                View Bookings
              </Button>
            </Link>
            <Link href="/dashboard/bot-settings" className="block">
              <Button variant="outline" className="w-full justify-start">
                <Smartphone className="h-4 w-4 mr-2" />
                Bot Settings
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function StatCard({
  icon,
  title,
  value,
  description,
  color,
  bgColor,
}: {
  icon: React.ReactNode
  title: string
  value: number
  description: string
  color: string
  bgColor: string
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 sm:px-6 pt-4 sm:pt-6">
        <CardTitle className="text-xs sm:text-sm font-medium truncate pr-2">{title}</CardTitle>
        <div className={`${bgColor} ${color} p-1.5 sm:p-2 rounded-lg flex-shrink-0`}>{icon}</div>
      </CardHeader>
      <CardContent className="px-4 sm:px-6 pb-4 sm:pb-6">
        <div className="text-xl sm:text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  )
}
