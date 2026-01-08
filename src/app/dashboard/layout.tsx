import { redirect } from "next/navigation"
import { createClientServer } from "@/lib/supabase/server"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Scissors, LogOut } from "lucide-react"
import { SidebarProvider, SidebarMenuButton, Sidebar } from "@/components/dashboard/sidebar"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = createClientServer()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session) {
    redirect("/login")
  }

  const handleSignOut = async () => {
    "use server"
    const supabase = createClientServer()
    await supabase.auth.signOut()
    redirect("/login")
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen bg-gray-50">
        {/* Top Navigation */}
        <nav className="border-b bg-white sticky top-0 z-50 shadow-sm">
          <div className="container mx-auto flex h-16 items-center justify-between px-4">
            <div className="flex items-center gap-3">
              <SidebarMenuButton />
              <Scissors className="h-6 w-6 text-primary hidden md:block" />
              <Link href="/dashboard" className="text-xl font-bold">
                Barbers SaaS
              </Link>
            </div>
            <form action={handleSignOut}>
              <Button type="submit" variant="ghost" size="sm" className="gap-2">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </form>
          </div>
        </nav>

        <div className="container mx-auto px-4 py-4 sm:py-6">
          <div className="flex gap-4 sm:gap-6">
            {/* Sidebar Navigation */}
            <Sidebar />

            {/* Main Content */}
            <main className="flex-1 min-w-0 w-full md:w-auto">{children}</main>
          </div>
        </div>
      </div>
    </SidebarProvider>
  )
}
