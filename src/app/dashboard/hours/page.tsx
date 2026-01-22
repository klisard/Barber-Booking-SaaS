"use client"

import { useEffect, useState } from "react"
import { createClientBrowser } from "@/lib/supabase/browser"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const DAYS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
]

type Staff = {
  id: string
  name: string
}

type WorkingHours = {
  id: string
  staff_id: string
  staff: Staff
  day_of_week: number
  start_time: string
  end_time: string
}

export default function HoursPage() {
  const [staff, setStaff] = useState<Staff[]>([])
  const [workingHours, setWorkingHours] = useState<WorkingHours[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingHours, setEditingHours] = useState<WorkingHours | null>(null)
  const [formData, setFormData] = useState({
    staff_id: "",
    day_of_week: 1,
    start_time: "09:00",
    end_time: "18:00",
  })

  const supabase = createClientBrowser()

  const fetchData = async () => {
    const [staffRes, hoursRes] = await Promise.all([
      supabase.from("staff").select("*").eq("active", true).order("name"),
      supabase
        .from("staff_working_hours")
        .select("*, staff(id, name)")
        .order("staff_id, day_of_week"),
    ])

    if (staffRes.data) setStaff(staffRes.data)
    if (hoursRes.data) setWorkingHours(hoursRes.data as any)
    setLoading(false)
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleOpenDialog = (hours?: WorkingHours) => {
    if (hours) {
      setEditingHours(hours)
      setFormData({
        staff_id: hours.staff_id,
        day_of_week: hours.day_of_week,
        start_time: hours.start_time,
        end_time: hours.end_time,
      })
    } else {
      setEditingHours(null)
      setFormData({
        staff_id: staff[0]?.id || "",
        day_of_week: 1,
        start_time: "09:00",
        end_time: "18:00",
      })
    }
    setDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setDialogOpen(false)
    setEditingHours(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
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

      if (editingHours) {
        const { error } = await supabase
          .from("staff_working_hours")
          .update({
            start_time: formData.start_time,
            end_time: formData.end_time,
          })
          .eq("id", editingHours.id)

        if (error) throw error
      } else {
        const { error } = await supabase.from("staff_working_hours").insert({
          tenant_id: membership.tenant_id,
          staff_id: formData.staff_id,
          day_of_week: formData.day_of_week,
          start_time: formData.start_time,
          end_time: formData.end_time,
        })

        if (error) throw error
      }

      await fetchData()
      handleCloseDialog()
    } catch (error: any) {
      alert(error.message || "An error occurred")
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete these working hours?")) return

    const { error } = await supabase
      .from("staff_working_hours")
      .delete()
      .eq("id", id)
    if (error) {
      alert("Error deleting hours: " + error.message)
    } else {
      await fetchData()
    }
  }

  if (loading) {
    return <div>Loading...</div>
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-bold">Working Hours</h1>
        <Button onClick={() => handleOpenDialog()}>Add Hours</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Staff Working Hours</CardTitle>
          <CardDescription>Manage working hours for each staff member</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Day</TableHead>
                <TableHead>Start Time</TableHead>
                <TableHead>End Time</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workingHours.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">
                    No working hours found. Add working hours for your staff!
                  </TableCell>
                </TableRow>
              ) : (
                workingHours.map((hours) => (
                  <TableRow key={hours.id}>
                    <TableCell className="font-medium">
                      {hours.staff?.name || "Unknown"}
                    </TableCell>
                    <TableCell>
                      {DAYS.find((d) => d.value === hours.day_of_week)?.label}
                    </TableCell>
                    <TableCell>{hours.start_time}</TableCell>
                    <TableCell>{hours.end_time}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDialog(hours)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDelete(hours.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>
                {editingHours ? "Edit Working Hours" : "Add Working Hours"}
              </DialogTitle>
              <DialogDescription>
                Set the working hours for a staff member on a specific day
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="staff_id">Staff Member</Label>
                <select
                  id="staff_id"
                  value={formData.staff_id}
                  onChange={(e) =>
                    setFormData({ ...formData, staff_id: e.target.value })
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  required
                  disabled={!!editingHours}
                >
                  <option value="">Select staff member</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="day_of_week">Day of Week</Label>
                <select
                  id="day_of_week"
                  value={formData.day_of_week}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      day_of_week: parseInt(e.target.value),
                    })
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  required
                  disabled={!!editingHours}
                >
                  {DAYS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="start_time">Start Time</Label>
                <Input
                  id="start_time"
                  type="time"
                  value={formData.start_time}
                  onChange={(e) =>
                    setFormData({ ...formData, start_time: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end_time">End Time</Label>
                <Input
                  id="end_time"
                  type="time"
                  value={formData.end_time}
                  onChange={(e) =>
                    setFormData({ ...formData, end_time: e.target.value })
                  }
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
