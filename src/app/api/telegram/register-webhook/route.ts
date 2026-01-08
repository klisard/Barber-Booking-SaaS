import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000"
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET

  if (!botToken || !webhookSecret) {
    return NextResponse.json(
      { error: "Missing TELEGRAM_BOT_TOKEN or TELEGRAM_WEBHOOK_SECRET" },
      { status: 500 }
    )
  }

  const webhookUrl = `${baseUrl}/api/telegram/webhook`

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/setWebhook`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: webhookUrl,
          secret_token: webhookSecret,
        }),
      }
    )

    const data = await response.json()

    if (data.ok) {
      return NextResponse.json({
        success: true,
        message: "Webhook registered successfully",
        webhookUrl,
      })
    } else {
      return NextResponse.json(
        { error: "Failed to register webhook", details: data },
        { status: 500 }
      )
    }
  } catch (error: any) {
    return NextResponse.json(
      { error: "Error registering webhook", message: error.message },
      { status: 500 }
    )
  }
}
