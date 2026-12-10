"use client"

import { OpsAiTabs } from "@/components/dashboard/ops/ops-ai-tabs"
import { OpsAiUsage } from "@/components/dashboard/ops/ops-ai-usage"
import { OpsTabs } from "@/components/dashboard/ops/ops-tabs"

export default function OpsAiUsagePage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-serif">營運</h1>
      <OpsTabs />
      <OpsAiTabs />
      <OpsAiUsage />
    </section>
  )
}
