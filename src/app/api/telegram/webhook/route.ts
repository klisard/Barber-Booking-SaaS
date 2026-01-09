import { NextRequest, NextResponse } from "next/server"
import { Telegraf, Context } from "telegraf"
import { createServiceRoleClient } from "@/lib/supabase/server"
import { getAvailability } from "@/lib/availability"
import { format, addDays, parseISO } from "date-fns"
import { zonedTimeToUtc, utcToZonedTime } from "date-fns-tz"

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN!)

type BotState =
  | "idle"
  | "choosing_service"
  | "choosing_staff"
  | "choosing_date"
  | "choosing_time"
  | "requesting_phone"
  | "confirming_booking"

interface BotSession {
  tenant_id: string
  telegram_user_id: number
  state: BotState
  context_json: {
    service_id?: string
    staff_id?: string | null
    date?: string
    time_slot?: { start: string; end: string }
    customer_id?: string
  }
}

async function getOrCreateSession(
  tenantId: string,
  telegramUserId: number
): Promise<BotSession> {
  const supabase = createServiceRoleClient()
  const { data: existing } = await supabase
    .from("bot_sessions")
    .select("*")
    .eq("tenant_id", tenantId)
    .eq("telegram_user_id", telegramUserId)
    .single()

  if (existing) {
    return existing as BotSession
  }

  const { data: newSession } = await supabase
    .from("bot_sessions")
    .insert({
      tenant_id: tenantId,
      telegram_user_id: telegramUserId,
      state: "idle",
      context_json: {},
    })
    .select()
    .single()

  return newSession as BotSession
}

async function updateSession(
  tenantId: string,
  telegramUserId: number,
  updates: Partial<BotSession>
) {
  const supabase = createServiceRoleClient()
  await supabase
    .from("bot_sessions")
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", tenantId)
    .eq("telegram_user_id", telegramUserId)
}

async function handleStart(ctx: Context, tenantId: string) {
  const session = await getOrCreateSession(tenantId, ctx.from!.id)

  // Get bot settings and tenant name
  const supabase = createServiceRoleClient()
  const [{ data: settings }, { data: tenant }] = await Promise.all([
    supabase
      .from("bot_settings")
      .select("welcome_message")
      .eq("tenant_id", tenantId)
      .single(),
    supabase
      .from("tenants")
      .select("name")
      .eq("id", tenantId)
      .single(),
  ])

  // Build welcome message with tenant name
  let welcomeMessage = settings?.welcome_message || "Welcome! Choose a service to book an appointment."
  
  // If welcome message doesn't include the tenant name, prepend it
  const tenantName = tenant?.name || "Barbershop"
  if (!welcomeMessage.includes(tenantName)) {
    welcomeMessage = `Welcome to ${tenantName}!\n\n${welcomeMessage}`
  }

  await ctx.reply(welcomeMessage)

  // Show services
  const { data: services } = await supabase
    .from("services")
    .select("id, name")
    .eq("tenant_id", tenantId)
    .eq("active", true)

  if (!services || services.length === 0) {
    await ctx.reply("No services available at the moment.")
    return
  }

  const keyboard = services.map((s) => [
    { text: s.name, callback_data: `service:${s.id}` },
  ])

  await ctx.reply("Please choose a service:", {
    reply_markup: {
      inline_keyboard: keyboard,
    },
  })

  await updateSession(tenantId, ctx.from!.id, {
    state: "choosing_service",
    context_json: {},
  })
}

async function handleServiceSelection(ctx: Context, tenantId: string, serviceId: string) {
  await updateSession(tenantId, ctx.from!.id, {
    state: "choosing_staff",
    context_json: { service_id: serviceId },
  })

  const supabase = createServiceRoleClient()
  const { data: staff } = await supabase
    .from("staff")
    .select("id, name")
    .eq("tenant_id", tenantId)
    .eq("active", true)

  if (!staff || staff.length === 0) {
    await ctx.reply("No staff available.")
    return
  }

  const keyboard = [
    ...staff.map((s) => [{ text: s.name, callback_data: `staff:${s.id}` }]),
    [{ text: "Any barber", callback_data: "staff:any" }],
  ]

  await ctx.reply("Choose a barber:", {
    reply_markup: {
      inline_keyboard: keyboard,
    },
  })
}

async function handleStaffSelection(
  ctx: Context,
  tenantId: string,
  staffId: string | null
) {
  const session = await getOrCreateSession(tenantId, ctx.from!.id)
  const serviceId = session.context_json.service_id!

  await updateSession(tenantId, ctx.from!.id, {
    state: "choosing_date",
    context_json: { ...session.context_json, staff_id: staffId },
  })

  const supabase = createServiceRoleClient()
  const { data: settings } = await supabase
    .from("bot_settings")
    .select("max_days_ahead")
    .eq("tenant_id", tenantId)
    .single()

  const maxDays = settings?.max_days_ahead || 30
  const dates: { text: string; callback_data: string }[] = []

  for (let i = 1; i <= Math.min(maxDays, 7); i++) {
    const date = addDays(new Date(), i)
    dates.push({
      text: format(date, "EEE, MMM d"),
      callback_data: `date:${format(date, "yyyy-MM-dd")}`,
    })
  }

  const keyboard = dates.map((d) => [d])

  await ctx.reply("Choose a date:", {
    reply_markup: {
      inline_keyboard: keyboard,
    },
  })
}

async function handleDateSelection(ctx: Context, tenantId: string, dateStr: string) {
  const session = await getOrCreateSession(tenantId, ctx.from!.id)
  const { service_id, staff_id } = session.context_json

  // Parse date string (yyyy-MM-dd) - parseISO will treat it as UTC midnight
  // The availability function will convert to tenant timezone for day-of-week calculation
  const selectedDate = parseISO(`${dateStr}T00:00:00Z`)

  const availability = await getAvailability({
    tenantId,
    staffId: staff_id || null,
    serviceId: service_id!,
    date: selectedDate,
  })

  if (availability.length === 0) {
    // Check what might be missing
    const supabase = createServiceRoleClient()
    
    const { data: staffCheck } = await supabase
      .from("staff")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .eq("active", true)
    
    const { data: hoursCheck } = await supabase
      .from("staff_working_hours")
      .select("staff_id, day_of_week")
      .eq("tenant_id", tenantId)
    
    const selectedDateParsed = parseISO(`${dateStr}T00:00:00Z`)
    const { data: tenantTz } = await supabase
      .from("tenants")
      .select("timezone")
      .eq("id", tenantId)
      .single()
    
    const zonedDate = tenantTz ? utcToZonedTime(selectedDateParsed, tenantTz.timezone) : selectedDateParsed
    const dayOfWeek = zonedDate.getDay()
    
    let errorMsg = "No available slots for this date. Please choose another date."
    
    await ctx.reply(errorMsg)
    return
  }

  await updateSession(tenantId, ctx.from!.id, {
    state: "choosing_time",
    context_json: { ...session.context_json, date: dateStr },
  })

  const keyboard = availability.slice(0, 12).map((slot) => [
    {
      text: format(slot.start, "HH:mm"),
      callback_data: `time:${slot.start.toISOString()}|${slot.end.toISOString()}`,
    },
  ])

  await ctx.reply("Choose a time slot:", {
    reply_markup: {
      inline_keyboard: keyboard,
    },
  })
}

async function handleTimeSelection(
  ctx: Context,
  tenantId: string,
  startStr: string,
  endStr: string
) {
  const session = await getOrCreateSession(tenantId, ctx.from!.id)
  const supabase = createServiceRoleClient()

  // Get service and staff details for confirmation
  const { data: service } = await supabase
    .from("services")
    .select("name, duration_min")
    .eq("id", session.context_json.service_id!)
    .single()

  let staffName = "Any barber"
  if (session.context_json.staff_id) {
    const { data: staff } = await supabase
      .from("staff")
      .select("name")
      .eq("id", session.context_json.staff_id)
      .single()
    if (staff) staffName = staff.name
  }

  const startDate = new Date(startStr)
  const endDate = new Date(endStr)

  // Validate dates
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    await ctx.reply("Invalid time slot. Please try selecting a time slot again.")
    return
  }

  await updateSession(tenantId, ctx.from!.id, {
    state: "requesting_phone",
    context_json: {
      ...session.context_json,
      time_slot: { start: startStr, end: endStr },
    },
  })

  await ctx.reply(
    `Booking Summary:\n\n` +
      `Service: ${service?.name}\n` +
      `Barber: ${staffName}\n` +
      `Date: ${format(startDate, "EEE, MMM d, yyyy")}\n` +
      `Time: ${format(startDate, "HH:mm")} - ${format(endDate, "HH:mm")}\n\n` +
      `Please share your phone number to confirm the booking.`,
    {
      reply_markup: {
        keyboard: [
          [
            {
              text: "📱 Share Phone Number",
              request_contact: true,
            },
          ],
        ],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    }
  )
}

async function handlePhoneContact(ctx: Context, tenantId: string) {
  const session = await getOrCreateSession(tenantId, ctx.from!.id)
  const phone = ctx.message && "contact" in ctx.message ? ctx.message.contact.phone_number : null
  const fullName = ctx.from?.first_name + (ctx.from?.last_name ? ` ${ctx.from.last_name}` : "")

  if (!phone) {
    await ctx.reply("Please share your phone number using the button.")
    return
  }

  const supabase = createServiceRoleClient()

  // Get or create customer
  let customerId: string
  const { data: existingCustomer } = await supabase
    .from("customers")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("telegram_user_id", ctx.from!.id)
    .single()

  if (existingCustomer) {
    customerId = existingCustomer.id
    await supabase
      .from("customers")
      .update({ phone, full_name: fullName })
      .eq("id", customerId)
  } else {
    const { data: newCustomer } = await supabase
      .from("customers")
      .insert({
        tenant_id: tenantId,
        telegram_user_id: ctx.from!.id,
        phone,
        full_name: fullName,
      })
      .select()
      .single()
    customerId = newCustomer!.id
  }

  // Create booking
  const { service_id, staff_id, time_slot } = session.context_json

  // If "any barber", we need to find an available staff member
  let finalStaffId = staff_id
  if (!finalStaffId || finalStaffId === "any") {
    // Get all active staff
    const { data: allStaff } = await supabase
      .from("staff")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("active", true)

    if (!allStaff || allStaff.length === 0) {
      await ctx.reply("Sorry, no barber is available at this time.")
      await updateSession(tenantId, ctx.from!.id, { state: "idle", context_json: {} })
      return
    }

    // Find staff with no overlapping bookings for this time slot
    const { data: bookings } = await supabase
      .from("bookings")
      .select("staff_id")
      .eq("tenant_id", tenantId)
      .eq("status", "confirmed")
      .lt("start_at", time_slot!.end)
      .gt("end_at", time_slot!.start)

    const bookedStaffIds = new Set(bookings?.map((b) => b.staff_id) || [])
    const availableStaff = allStaff.find((s) => !bookedStaffIds.has(s.id))
    
    if (availableStaff) {
      finalStaffId = availableStaff.id
    } else {
      await ctx.reply("Sorry, no barber is available at this time. Please try another slot.")
      await updateSession(tenantId, ctx.from!.id, { state: "idle", context_json: {} })
      return
    }
  }

  const { data: booking, error } = await supabase
    .from("bookings")
    .insert({
      tenant_id: tenantId,
      staff_id: finalStaffId,
      service_id: service_id!,
      customer_id: customerId,
      start_at: time_slot!.start,
      end_at: time_slot!.end,
      status: "confirmed",
      source: "telegram",
    })
    .select()
    .single()

  if (error) {
    console.error("Booking error:", error)
    await ctx.reply(
      "Sorry, there was an error creating your booking. This time slot may have been taken. Please try again."
    )
    await updateSession(tenantId, ctx.from!.id, { state: "idle", context_json: {} })
    return
  }

  await ctx.reply(
    `✅ Booking confirmed!\n\n` +
      `Booking ID: ${booking.id.slice(0, 8)}\n` +
      `We'll see you on ${format(new Date(time_slot!.start), "EEE, MMM d, yyyy 'at' HH:mm")}\n\n` +
      `Use /mybookings to view your bookings or /cancel to cancel.`,
    {
      reply_markup: {
        remove_keyboard: true,
      },
    }
  )

  await updateSession(tenantId, ctx.from!.id, { state: "idle", context_json: {} })
}

async function handleMyBookings(ctx: Context, tenantId: string) {
  const supabase = createServiceRoleClient()
  
  // First get customer ID
  const { data: customer } = await supabase
    .from("customers")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("telegram_user_id", ctx.from!.id)
    .single()

  if (!customer) {
    await ctx.reply("You have no bookings.")
    return
  }

  const { data: bookings } = await supabase
    .from("bookings")
    .select("*, services(name), staff(name)")
    .eq("tenant_id", tenantId)
    .eq("customer_id", customer.id)
    .eq("status", "confirmed")
    .order("start_at", { ascending: true })

  if (!bookings || bookings.length === 0) {
    await ctx.reply("You have no upcoming bookings.")
    return
  }

  let message = "Your upcoming bookings:\n\n"
  for (const booking of bookings) {
    const start = new Date(booking.start_at)
    message += `📅 ${format(start, "MMM d, yyyy 'at' HH:mm")}\n`
    message += `Service: ${(booking.services as any)?.name || "Unknown"}\n`
    message += `Barber: ${(booking.staff as any)?.name || "Unknown"}\n`
    message += `ID: ${booking.id.slice(0, 8)}\n\n`
  }

  await ctx.reply(message)
}

async function handleCancel(ctx: Context) {
  await ctx.reply("Please send your booking ID to cancel. You can find it in /mybookings")
  // In a full implementation, you'd handle booking cancellation here
}

// Set up bot handlers
bot.command("start", async (ctx) => {
  const startParam = ctx.message.text?.split(" ")[1] || ""
  let tenantId: string | null = null

  if (startParam.startsWith("TENANT_")) {
    tenantId = startParam.replace("TENANT_", "")
  } else {
    // Default tenant for testing - in production, you'd handle this differently
    const supabase = createServiceRoleClient()
    const { data: tenants } = await supabase.from("tenants").select("id").limit(1)
    if (tenants && tenants.length > 0) {
      tenantId = tenants[0].id
    }
  }

  if (!tenantId) {
    await ctx.reply("Invalid tenant. Please use the correct booking link.")
    return
  }

  await handleStart(ctx, tenantId)
})

bot.command("book", async (ctx) => {
  const supabase = createServiceRoleClient()
  const { data: session } = await supabase
    .from("bot_sessions")
    .select("tenant_id")
    .eq("telegram_user_id", ctx.from!.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .single()

  if (session?.tenant_id) {
    await handleStart(ctx, session.tenant_id)
  } else {
    await ctx.reply("Please use /start with a valid tenant link.")
  }
})

bot.command("mybookings", async (ctx) => {
  const supabase = createServiceRoleClient()
  const { data: session } = await supabase
    .from("bot_sessions")
    .select("tenant_id")
    .eq("telegram_user_id", ctx.from!.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .single()

  if (session?.tenant_id) {
    await handleMyBookings(ctx, session.tenant_id)
  } else {
    await ctx.reply("Please use /start first.")
  }
})

bot.command("cancel", handleCancel)

bot.on("callback_query", async (ctx) => {
  // Answer callback query immediately to prevent timeout
  // Catch errors in case the query is already expired
  try {
    await ctx.answerCbQuery().catch(() => {
      // Query might be expired, but we'll still process it
    })
  } catch (error) {
    // Ignore expired query errors
  }

  // Check if it's a data callback query (not a game query)
  if (!("data" in ctx.callbackQuery)) {
    return
  }

  const data = ctx.callbackQuery.data

  const supabase = createServiceRoleClient()
  const { data: session } = await supabase
    .from("bot_sessions")
    .select("tenant_id")
    .eq("telegram_user_id", ctx.from!.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .single()

  if (!session?.tenant_id) {
    await ctx.reply("Please use /start first.")
    return
  }

  if (data?.startsWith("service:")) {
    const serviceId = data.replace("service:", "")
    await handleServiceSelection(ctx, session.tenant_id, serviceId)
  } else if (data?.startsWith("staff:")) {
    const staffId = data.replace("staff:", "")
    await handleStaffSelection(ctx, session.tenant_id, staffId === "any" ? null : staffId)
  } else if (data?.startsWith("date:")) {
    const dateStr = data.replace("date:", "")
    await handleDateSelection(ctx, session.tenant_id, dateStr)
  } else if (data?.startsWith("time:")) {
    const timeData = data.replace("time:", "")
    const [startStr, endStr] = timeData.split("|")
    if (startStr && endStr) {
      await handleTimeSelection(ctx, session.tenant_id, startStr, endStr)
    } else {
      await ctx.reply("Invalid time slot. Please try again.")
    }
  }
})

bot.on("contact", async (ctx) => {
  const supabase = createServiceRoleClient()
  const { data: session } = await supabase
    .from("bot_sessions")
    .select("tenant_id, state")
    .eq("telegram_user_id", ctx.from!.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .single()

  if (session?.state === "requesting_phone" && session.tenant_id) {
    await handlePhoneContact(ctx, session.tenant_id)
  }
})

export async function POST(request: NextRequest) {
  try {
    // Verify webhook secret
    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token")
    if (secret !== process.env.TELEGRAM_WEBHOOK_SECRET) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    
    // Handle update with error catching
    try {
      await bot.handleUpdate(body)
    } catch (error: any) {
      // Log but don't fail the request - Telegram will retry if needed
      console.error("Error processing update:", error?.message || error)
      // If it's a callback query timeout, it's not critical
      if (error?.response?.description?.includes("query is too old")) {
        // This is expected for old callback queries, just log it
        console.log("Callback query expired (this is normal for old queries)")
      } else {
        // For other errors, log more details
        console.error("Update processing error:", {
          update_id: body.update_id,
          error: error?.message,
          stack: error?.stack,
        })
      }
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Webhook error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
