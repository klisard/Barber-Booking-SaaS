import { redirect } from "next/navigation"
import { createClientServer } from "@/lib/supabase/server"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Scissors, Calendar, Users, Clock, Smartphone, BarChart3, MapPin, Phone } from "lucide-react"
import { createServiceRoleClient } from "@/lib/supabase/server"

export default async function Home() {
  const supabase = createClientServer()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (session) {
    redirect("/dashboard")
  }

  // Fetch public barbershops data (using service role for now, in production you'd want public RLS)
  const publicSupabase = createServiceRoleClient()
  
  const { data: barbershops } = await publicSupabase
    .from("tenants")
    .select("id, name, timezone, created_at")
    .order("created_at", { ascending: false })
    .limit(12)

  // Fetch staff for each barbershop
  const barbershopsWithStaff = await Promise.all(
    (barbershops || []).map(async (shop) => {
      const { data: staff } = await publicSupabase
        .from("staff")
        .select("id, name, active")
        .eq("tenant_id", shop.id)
        .eq("active", true)
        .limit(5)

      const { data: services } = await publicSupabase
        .from("services")
        .select("id, name, duration_min")
        .eq("tenant_id", shop.id)
        .eq("active", true)
        .limit(5)

      return {
        ...shop,
        staff: staff || [],
        services: services || [],
      }
    })
  )

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      {/* Navigation */}
      <nav className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Scissors className="h-6 w-6 text-primary" />
            <span className="text-xl font-bold">Barbers SaaS</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="#barbershops">
              <Button variant="ghost">Find Barbershop</Button>
            </Link>
            <Link href="/login">
              <Button variant="ghost">Sign In</Button>
            </Link>
            <Link href="/login">
              <Button>Get Started</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20">
        <div className="text-center max-w-4xl mx-auto">
          <h1 className="text-5xl md:text-6xl font-bold mb-6 bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">
            AI-Powered Booking Platform
            <br />
            for Modern Barbershops
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            Streamline your barbershop operations with automated bookings, staff management, and customer insights.
            All powered by Telegram AI booking bot.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/login">
              <Button size="lg" className="text-lg px-8">
                Start Free Trial
              </Button>
            </Link>
            <Button size="lg" variant="outline" className="text-lg px-8">
              Watch Demo
            </Button>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-3xl font-bold text-center mb-12">Features</h2>
        <div className="grid md:grid-cols-3 gap-8">
          <Card
            icon={<Smartphone className="h-8 w-8" />}
            title="Telegram Bot Booking"
            description="Customers book appointments directly through Telegram. No app downloads needed."
          />
          <Card
            icon={<Calendar className="h-8 w-8" />}
            title="Smart Scheduling"
            description="Automated slot generation based on staff availability, working hours, and time off."
          />
          <Card
            icon={<Users className="h-8 w-8" />}
            title="Staff Management"
            description="Manage multiple barbers, set working hours, and track time off all in one place."
          />
          <Card
            icon={<Clock className="h-8 w-8" />}
            title="Real-Time Updates"
            description="Get instant notifications for new bookings, cancellations, and schedule changes."
          />
          <Card
            icon={<BarChart3 className="h-8 w-8" />}
            title="Analytics Dashboard"
            description="Track bookings, revenue, and customer trends with comprehensive analytics."
          />
          <Card
            icon={<Scissors className="h-8 w-8" />}
            title="Service Management"
            description="Create and manage services with custom durations and pricing."
          />
        </div>
      </section>

      {/* Barbershops Directory */}
      <section id="barbershops" className="bg-gray-50 py-16">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Find Your Barbershop</h2>
            <p className="text-gray-600 text-lg">
              Browse our network of barbershops and book your appointment
            </p>
          </div>

          {barbershopsWithStaff.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {barbershopsWithStaff.map((shop) => (
                <BarbershopCard key={shop.id} shop={shop} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <Scissors className="h-12 w-12 mx-auto text-gray-400 mb-4" />
              <p className="text-gray-600">No barbershops available yet. Check back soon!</p>
            </div>
          )}
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-primary text-primary-foreground py-16">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold mb-4">Ready to Transform Your Barbershop?</h2>
          <p className="text-xl mb-8 opacity-90">
            Join hundreds of barbershops already using our platform
          </p>
          <Link href="/login">
            <Button size="lg" variant="secondary" className="text-lg px-8">
              Get Started Today
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8">
        <div className="container mx-auto px-4 text-center text-gray-600">
          <p>&copy; 2024 Barbers SaaS. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}

function Card({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="p-6 rounded-lg border bg-white hover:shadow-lg transition-shadow">
      <div className="text-primary mb-4">{icon}</div>
      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      <p className="text-gray-600">{description}</p>
    </div>
  )
}

function BarbershopCard({ shop }: { shop: any }) {
  // Get bot username from environment variable
  // Format: https://t.me/BOT_USERNAME?start=TENANT_<tenant-id>
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "your_bot_username"
  const botLink = `https://t.me/${botUsername}?start=TENANT_${shop.id}`

  return (
    <div className="bg-white rounded-lg border shadow-sm hover:shadow-lg transition-shadow overflow-hidden">
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Scissors className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h3 className="text-xl font-bold">{shop.name}</h3>
              <div className="flex items-center gap-1 text-sm text-gray-600 mt-1">
                <MapPin className="h-4 w-4" />
                <span>Timezone: {shop.timezone}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Staff */}
        {shop.staff.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              <Users className="h-4 w-4" />
              Barbers ({shop.staff.length})
            </h4>
            <div className="flex flex-wrap gap-2">
              {shop.staff.map((barber: any) => (
                <span
                  key={barber.id}
                  className="px-2 py-1 bg-gray-100 rounded-md text-sm text-gray-700"
                >
                  {barber.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Services */}
        {shop.services.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              <Scissors className="h-4 w-4" />
              Services ({shop.services.length})
            </h4>
            <div className="space-y-1">
              {shop.services.map((service: any) => (
                <div
                  key={service.id}
                  className="flex items-center justify-between text-sm text-gray-600"
                >
                  <span>{service.name}</span>
                  <span className="text-gray-400">{service.duration_min} min</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Book Button */}
        <Link
          href={botLink}
          target="_blank"
          rel="noopener noreferrer"
          className="block mt-4"
        >
          <Button className="w-full" size="sm">
            <Smartphone className="h-4 w-4 mr-2" />
            Book via Telegram
          </Button>
        </Link>
      </div>
    </div>
  )
}
