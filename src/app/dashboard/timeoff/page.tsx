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

type Staff = {
  id: string
  name: string
}

type TimeOff = {
  id: string
  staff_id: string
  staff: Staff
  start_at: string
  end_at: string
  reason: string | null
}

export default function TimeOffPage() {
  const [staff, setStaff] = useState<Staff[]>([])
  const [timeOff, setTimeOff] = useState<TimeOff[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTimeOff, setEditingTimeOff] = useState<TimeOff | null>(null)
  const [formData, setFormData] = useState({
    staff_id: "",
    start_at: "",
    end_at: "",
    reason: "",
  })

  const supabase = createClientBrowser()

  const fetchData = async () => {
    const [staffRes, timeOffRes] = await Promise.all([
      supabase.from("staff").select("*").eq("active", true).order("name"),
      supabase
        .from("staff_time_off")
        .select("*, staff(id, name)")
        .order("start_at", { ascending: false }),
    ])

    if (staffRes.data) setStaff(staffRes.data)
    if (timeOffRes.data) setTimeOff(timeOffRes.data as any)
    setLoading(false)
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleOpenDialog = (timeOffItem?: TimeOff) => {
    if (timeOffItem) {
      setEditingTimeOff(timeOffItem)
      setFormData({
        staff_id: timeOffItem.staff_id,
        start_at: timeOffItem.start_at.slice(0, 16),
        end_at: timeOffItem.end_at.slice(0, 16),
        reason: timeOffItem.reason || "",
      })
    } else {
      setEditingTimeOff(null)
      setFormData({
        staff_id: staff[0]?.id || "",
        start_at: "",
        end_at: "",
        reason: "",
      })
    }
    setDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setDialogOpen(false)
    setEditingTimeOff(null)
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

      if (editingTimeOff) {
        const { error } = await supabase
          .from("staff_time_off")
          .update({
            start_at: formData.start_at,
            end_at: formData.end_at,
            reason: formData.reason || null,
          })
          .eq("id", editingTimeOff.id)

        if (error) throw error
      } else {
        const { error } = await supabase.from("staff_time_off").insert({
          tenant_id: membership.tenant_id,
          staff_id: formData.staff_id,
          start_at: formData.start_at,
          end_at: formData.end_at,
          reason: formData.reason || null,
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
    if (!confirm("Are you sure you want to delete this time off entry?")) return

    const { error } = await supabase
      .from("staff_time_off")
      .delete()
      .eq("id", id)
    if (error) {
      alert("Error deleting time off: " + error.message)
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
        <h1 className="text-3xl font-bold">Time Off</h1>
        <Button onClick={() => handleOpenDialog()}>Add Time Off</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Staff Time Off</CardTitle>
          <CardDescription>Manage time off requests and schedules</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {timeOff.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">
                    No time off entries found.
                  </TableCell>
                </TableRow>
              ) : (
                timeOff.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {item.staff?.name || "Unknown"}
                    </TableCell>
                    <TableCell>
                      {new Date(item.start_at).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {new Date(item.end_at).toLocaleString()}
                    </TableCell>
                    <TableCell>{item.reason || "-"}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDialog(item)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDelete(item.id)}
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
                {editingTimeOff ? "Edit Time Off" : "Add Time Off"}
              </DialogTitle>
              <DialogDescription>
                Record time off for a staff member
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
                  disabled={!!editingTimeOff}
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
                <Label htmlFor="start_at">Start Date & Time</Label>
                <Input
                  id="start_at"
                  type="datetime-local"
                  value={formData.start_at}
                  onChange={(e) =>
                    setFormData({ ...formData, start_at: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end_at">End Date & Time</Label>
                <Input
                  id="end_at"
                  type="datetime-local"
                  value={formData.end_at}
                  onChange={(e) =>
                    setFormData({ ...formData, end_at: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reason">Reason (optional)</Label>
                <Input
                  id="reason"
                  value={formData.reason}
                  onChange={(e) =>
                    setFormData({ ...formData, reason: e.target.value })
                  }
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
