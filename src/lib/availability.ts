import { createServiceRoleClient } from './supabase/server'
import { format, addDays, startOfDay, setHours, setMinutes, isBefore, isAfter } from 'date-fns'
import { zonedTimeToUtc, utcToZonedTime } from 'date-fns-tz'

export interface TimeSlot {
  start: Date
  end: Date
  available: boolean
}

export interface AvailabilityParams {
  tenantId: string
  staffId: string | null // null means "any barber"
  serviceId: string
  date: Date
}

/**
 * Get available time slots for a given date, staff, and service
 */
export async function getAvailability(params: AvailabilityParams): Promise<TimeSlot[]> {
  const { tenantId, staffId, serviceId, date } = params
  const supabase = createServiceRoleClient()

  // Get tenant timezone and bot settings
  const { data: tenant } = await supabase
    .from('tenants')
    .select('timezone')
    .eq('id', tenantId)
    .single()

  if (!tenant) {
    throw new Error('Tenant not found')
  }

  const { data: botSettings } = await supabase
    .from('bot_settings')
    .select('slot_interval_min')
    .eq('tenant_id', tenantId)
    .single()

  const slotInterval = botSettings?.slot_interval_min || 30

  // Get service duration
  const { data: service } = await supabase
    .from('services')
    .select('duration_min')
    .eq('id', serviceId)
    .eq('tenant_id', tenantId)
    .single()

  if (!service) {
    throw new Error('Service not found')
  }

  const serviceDuration = service.duration_min

  // Get staff members to check
  let staffMembers: { id: string }[] = []
  if (staffId) {
    const { data: staff } = await supabase
      .from('staff')
      .select('id')
      .eq('id', staffId)
      .eq('tenant_id', tenantId)
      .eq('active', true)
      .single()
    
    if (staff) {
      staffMembers = [staff]
    }
  } else {
    const { data: allStaff } = await supabase
      .from('staff')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('active', true)
    
    if (allStaff) {
      staffMembers = allStaff
    }
  }

  if (staffMembers.length === 0) {
    console.log(`No active staff found for tenant ${tenantId}`)
    return []
  }

  // Get day of week (0 = Sunday, 6 = Saturday)
  const zonedDate = utcToZonedTime(date, tenant.timezone)
  const dayOfWeek = zonedDate.getDay()

  // Get working hours for all staff members for this day
  const { data: workingHours } = await supabase
    .from('staff_working_hours')
    .select('staff_id, start_time, end_time')
    .eq('tenant_id', tenantId)
    .eq('day_of_week', dayOfWeek)
    .in('staff_id', staffMembers.map(s => s.id))

  if (!workingHours || workingHours.length === 0) {
    console.log(`No working hours found for tenant ${tenantId}, day ${dayOfWeek}, staff: ${staffMembers.map(s => s.id).join(', ')}`)
    return []
  }

  // Get time off for all staff members that overlaps with this date
  const dayStart = startOfDay(zonedDate)
  const dayEnd = new Date(dayStart)
  dayEnd.setHours(23, 59, 59, 999)

  const { data: timeOff } = await supabase
    .from('staff_time_off')
    .select('staff_id, start_at, end_at')
    .eq('tenant_id', tenantId)
    .in('staff_id', staffMembers.map(s => s.id))
    .lte('start_at', dayEnd.toISOString())
    .gte('end_at', dayStart.toISOString())

  // Get existing bookings for this date
  const { data: bookings } = await supabase
    .from('bookings')
    .select('staff_id, start_at, end_at')
    .eq('tenant_id', tenantId)
    .in('staff_id', staffMembers.map(s => s.id))
    .eq('status', 'confirmed')
    .gte('start_at', dayStart.toISOString())
    .lte('start_at', dayEnd.toISOString())

  // Generate all possible slots for the day
  const slots: TimeSlot[] = []
  const allSlots: { start: Date; end: Date; staffId: string }[] = []

  for (const hours of workingHours) {
    const [startHour, startMin] = hours.start_time.split(':').map(Number)
    const [endHour, endMin] = hours.end_time.split(':').map(Number)

    let currentTime = setMinutes(setHours(dayStart, startHour), startMin)
    const endTime = setMinutes(setHours(dayStart, endHour), endMin)

    while (currentTime < endTime) {
      const slotEnd = new Date(currentTime.getTime() + serviceDuration * 60 * 1000)
      
      if (slotEnd <= endTime) {
        allSlots.push({
          start: currentTime,
          end: slotEnd,
          staffId: hours.staff_id,
        })
      }

      currentTime = new Date(currentTime.getTime() + slotInterval * 60 * 1000)
    }
  }

  // Check each slot for availability
  for (const slot of allSlots) {
    // Check if slot is in the past
    if (isBefore(slot.start, new Date())) {
      continue
    }

    // Check if slot conflicts with time off
    const hasTimeOff = timeOff?.some(to => {
      const toStart = new Date(to.start_at)
      const toEnd = new Date(to.end_at)
      return (
        to.staff_id === slot.staffId &&
        ((slot.start >= toStart && slot.start < toEnd) ||
         (slot.end > toStart && slot.end <= toEnd) ||
         (slot.start <= toStart && slot.end >= toEnd))
      )
    })

    if (hasTimeOff) {
      continue
    }

    // Check if slot conflicts with existing bookings
    const hasBooking = bookings?.some(booking => {
      const bookingStart = new Date(booking.start_at)
      const bookingEnd = new Date(booking.end_at)
      return (
        booking.staff_id === slot.staffId &&
        ((slot.start >= bookingStart && slot.start < bookingEnd) ||
         (slot.end > bookingStart && slot.end <= bookingEnd) ||
         (slot.start <= bookingStart && slot.end >= bookingEnd))
      )
    })

    if (hasBooking) {
      continue
    }

    // Slot is available
    slots.push({
      start: zonedTimeToUtc(slot.start, tenant.timezone),
      end: zonedTimeToUtc(slot.end, tenant.timezone),
      available: true,
    })
  }

  // Sort slots by start time and return first 12
  return slots
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, 12)
}
