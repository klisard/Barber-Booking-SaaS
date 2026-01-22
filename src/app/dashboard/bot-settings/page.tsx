"use client"

import { useEffect, useState, useCallback } from "react"
import { createClientBrowser } from "@/lib/supabase/browser"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

type BotSettings = {
  tenant_id: string
  welcome_message: string
  slot_interval_min: number
  max_days_ahead: number
}

export default function BotSettingsPage() {
  const [settings, setSettings] = useState<BotSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    welcome_message: "",
    slot_interval_min: 30,
    max_days_ahead: 30,
  })

  const supabase = createClientBrowser()

  const fetchSettings = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { data: membership } = await supabase
      .from("memberships")
      .select("tenant_id")
      .eq("user_id", user?.id)
      .single()

    if (!membership) {
      setLoading(false)
      return
    }

    const { data, error } = await supabase
      .from("bot_settings")
      .select("*")
      .eq("tenant_id", membership.tenant_id)
      .single()

    if (error && error.code !== "PGRST116") {
      console.error("Error fetching settings:", error)
    } else if (data) {
      setSettings(data)
      setFormData({
        welcome_message: data.welcome_message,
        slot_interval_min: data.slot_interval_min,
        max_days_ahead: data.max_days_ahead,
      })
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      const { data: membership } = await supabase
        .from("memberships")
        .select("tenant_id")
        .eq("user_id", user?.id)
        .single()

      if (!membership) throw new Error("No tenant found")

      if (settings) {
        const { error } = await supabase
          .from("bot_settings")
          .update({
            welcome_message: formData.welcome_message,
            slot_interval_min: formData.slot_interval_min,
            max_days_ahead: formData.max_days_ahead,
            updated_at: new Date().toISOString(),
          })
          .eq("tenant_id", membership.tenant_id)

        if (error) throw error
      } else {
        const { error } = await supabase.from("bot_settings").insert({
          tenant_id: membership.tenant_id,
          welcome_message: formData.welcome_message,
          slot_interval_min: formData.slot_interval_min,
          max_days_ahead: formData.max_days_ahead,
        })

        if (error) throw error
      }

      await fetchSettings()
      alert("Settings saved successfully!")
    } catch (error: any) {
      alert("Error saving settings: " + error.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold mb-2 sm:mb-4">Bot Settings</h1>
        <p className="text-sm sm:text-base text-gray-600">Configure your Telegram booking bot settings</p>
      </div>

      <Card>
        <CardHeader className="px-4 sm:px-6">
          <CardTitle className="text-lg sm:text-xl">Telegram Bot Configuration</CardTitle>
          <CardDescription className="text-sm">
            Configure your Telegram booking bot settings
          </CardDescription>
        </CardHeader>
        <CardContent className="px-4 sm:px-6 pb-4 sm:pb-6">
          <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
            <div className="space-y-2">
              <Label htmlFor="welcome_message" className="text-sm sm:text-base">Welcome Message</Label>
              <textarea
                id="welcome_message"
                value={formData.welcome_message}
                onChange={(e) =>
                  setFormData({ ...formData, welcome_message: e.target.value })
                }
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-y"
                required
              />
              <p className="text-xs sm:text-sm text-gray-500">
                This message will be shown when customers start the bot. Your barbershop name will be automatically prepended (e.g., &quot;Welcome to [Your Barbershop Name]!&quot;).
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="slot_interval_min" className="text-sm sm:text-base">Slot Interval (minutes)</Label>
              <Input
                id="slot_interval_min"
                type="number"
                min="5"
                max="60"
                value={formData.slot_interval_min}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    slot_interval_min: parseInt(e.target.value) || 0,
                  })
                }
                className="text-sm sm:text-base"
                required
              />
              <p className="text-xs sm:text-sm text-gray-500">
                The time interval between available booking slots (e.g., 30 = slots every 30 minutes)
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="max_days_ahead" className="text-sm sm:text-base">Max Days Ahead</Label>
              <Input
                id="max_days_ahead"
                type="number"
                min="1"
                max="90"
                value={formData.max_days_ahead}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    max_days_ahead: parseInt(e.target.value) || 0,
                  })
                }
                className="text-sm sm:text-base"
                required
              />
              <p className="text-xs sm:text-sm text-gray-500">
                Maximum number of days in advance customers can book
              </p>
            </div>
            <Button type="submit" disabled={saving} className="w-full sm:w-auto">
              {saving ? "Saving..." : "Save Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
