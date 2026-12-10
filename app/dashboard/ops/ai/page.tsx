"use client"

import { OpsAiGuilds } from "@/components/dashboard/ops/ops-ai-guilds"
import { OpsAiTabs } from "@/components/dashboard/ops/ops-ai-tabs"
import { OpsTabs } from "@/components/dashboard/ops/ops-tabs"

export default function OpsAiPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-serif">營運</h1>
      <OpsTabs />
      <OpsAiTabs />
      <OpsAiGuilds />
    </section>
  )
}
